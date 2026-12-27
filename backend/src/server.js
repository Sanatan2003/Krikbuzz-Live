import "dotenv/config";
import express from "express";
import http from "http";
import cors from "cors";
import mongoose from "mongoose";
import rateLimit from "express-rate-limit";
import {User,Ball,Prediction,Chat} from "./models.js";
import {signup,login,requireAuth,requireAdmin} from "./auth.js";
import {initSocket,broadcastChat} from "./socket.js";
import {moderateMessage,matchAnswer} from "./ai.js";
import {startSimulator} from "./simulator.js";
import {getCurrentMatches} from "./cricketData.js";

const app=express(),server=http.createServer(app);
const allowedOrigins = [
  "http://localhost:5173",
  "https://krikbuzz-live-7lme.vercel.app"
];

app.use(cors({
  origin: allowedOrigins,
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));
// app.use(cors({origin:(process.env.CLIENT_ORIGIN||"http://localhost:5173").split(","),credentials:true}));
app.use(express.json({limit:"1mb"}));
app.get("/api/health",(_,res)=>res.json({status:"ok"}));
app.get("/api/cricket/matches",async(_,res)=>{try{res.set("Cache-Control","no-store");res.json({matches:await getCurrentMatches()});}catch(e){res.status(e.status||502).json({error:e.message});}});
app.post("/api/auth/signup",signup); app.post("/api/auth/login",login);
app.get("/api/matches",async(_,res)=>{
 const last=await Ball.findOne({matchId:"demo"}).sort({seq:-1}).lean();
 res.json([{id:"demo",name:"India vs World XI",status:"LIVE",...(await scorecard("demo"))}]);
});
app.get("/api/matches/:id/balls",async(req,res)=>{
 const since=Math.max(0,Number(req.query.since)||0);
 const balls=await Ball.find({matchId:req.params.id,seq:{$gt:since}}).sort({seq:1}).lean();
 res.json({balls});
});
app.post("/api/matches/:id/predictions",requireAuth,async(req,res)=>{
 const {innings,over,bucket}=req.body||{};
 if(!Number.isInteger(innings)||!Number.isInteger(over)||!["0-5","6-10","11+"].includes(bucket)) return res.status(400).json({error:"Invalid prediction"});
 const latest=await Ball.findOne({matchId:req.params.id}).sort({seq:-1}).lean();
 if(latest&&latest.innings===innings&&latest.over>=over) return res.status(409).json({error:"This over has already started"});
 try{const p=await Prediction.create({matchId:req.params.id,userId:req.auth.sub,innings,over,bucket});res.status(201).json(p);}
 catch{return res.status(409).json({error:"You have already predicted for this over"});}
});
app.get("/api/matches/:id/leaderboard",async(req,res)=>{
 const rows=await Prediction.aggregate([{$match:{matchId:req.params.id}},{$group:{_id:"$userId",points:{$sum:"$points"}}},{$sort:{points:-1}},{$limit:50},{$lookup:{from:"users",localField:"_id",foreignField:"_id",as:"user"}},{$unwind:"$user"},{$project:{_id:0,name:"$user.name",points:1}}]);
 res.json({leaderboard:rows});
});
const chatLimiter=rateLimit({windowMs:10000,max:5,standardHeaders:true,legacyHeaders:false,message:{error:"Chat limit: 5 messages per 10 seconds"}});
app.post("/api/matches/:id/chat",requireAuth,chatLimiter,async(req,res)=>{
 const text=String(req.body?.text||"").trim();
 if(!text||text.length>300) return res.status(400).json({error:"Message must be 1-300 characters"});
 if(!await moderateMessage(text)) return res.status(422).json({error:"Message blocked by AI moderation"});
 const user=await User.findById(req.auth.sub).lean();
 const msg=await Chat.create({matchId:req.params.id,userId:user._id,name:user.name,text});
 const out={id:msg._id,name:msg.name,text:msg.text,createdAt:msg.createdAt};
 broadcastChat(req.params.id,out);res.status(201).json(out);
});
app.post("/api/matches/:id/ask",async(req,res)=>{
 const question=String(req.body?.question||"").trim();
 if(!question) return res.status(400).json({error:"question is required"});
 const stats=await scorecard(req.params.id);
 const answer=await matchAnswer(question,stats);
 res.json({answer});
});
app.post("/api/matches/:id/simulate",requireAuth,requireAdmin,async(req,res)=>{
 if(req.params.id!=="demo") return res.status(404).json({error:"Unknown demo match"});
 await startSimulator();res.json({status:"simulation_running"});
});
async function scorecard(matchId){
 const balls=await Ball.find({matchId}).sort({seq:1}).lean();
 const runs=balls.reduce((n,b)=>n+(b.totalRuns||0),0),wickets=balls.filter(b=>b.wicket).length;
 const legal=balls.filter(b=>b.legal).length,overs=`${Math.floor(legal/6)}.${legal%6}`;
 const runRate=legal?Number((runs/(legal/6)).toFixed(2)):0;
 const bat={};for(const b of balls){bat[b.batter]??=0;bat[b.batter]+=b.runs||0;}
 const top=Object.entries(bat).sort((a,b)=>b[1]-a[1])[0];
 return {runs,wickets,overs,runRate,topScorer:top?{name:top[0],runs:top[1]}:null,balls:balls.length};
}
const port=process.env.PORT||7000;
if(!process.env.JWT_SECRET) throw new Error("JWT_SECRET is required");
await mongoose.connect(process.env.MONGODB_URI);
initSocket(server);
server.listen(port,async()=>{console.log(`Krikbuzz API listening on ${port}`);if(process.env.ENABLE_DEMO_SIMULATOR==="true"&&!process.env.CRICKETDATA_API_KEY) await startSimulator();});
