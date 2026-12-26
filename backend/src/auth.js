import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import {User} from "./models.js";

export async function signup(req,res){
  try{
    const {email,password,name}=req.body||{};
    if(!email||!password||!name) return res.status(400).json({error:"name, email and password are required"});
    if(password.length<8) return res.status(400).json({error:"Password must be at least 8 characters"});
    const normalized=email.toLowerCase().trim();
    if(await User.findOne({email:normalized})) return res.status(409).json({error:"Email already registered"});
    const role=normalized===process.env.ADMIN_EMAIL?.toLowerCase()?"admin":"fan";
    const user=await User.create({name,email:normalized,password:await bcrypt.hash(password,12),role});
    return res.status(201).json(issueToken(user));
  }catch(e){return res.status(500).json({error:"Signup failed"});}
}
export async function login(req,res){
  const {email,password}=req.body||{};
  const user=await User.findOne({email:String(email||"").toLowerCase().trim()});
  if(!user||!await bcrypt.compare(password||"",user.password)) return res.status(401).json({error:"Invalid email or password"});
  return res.json(issueToken(user));
}
function issueToken(user){
  const safe={id:user._id,name:user.name,email:user.email,role:user.role};
  return {token:jwt.sign({sub:String(user._id),role:user.role},process.env.JWT_SECRET,{expiresIn:"7d"}),user:safe};
}
export function requireAuth(req,res,next){
  const token=req.headers.authorization?.replace(/^Bearer\s+/i,"");
  if(!token) return res.status(401).json({error:"Authentication required"});
  try{req.auth=jwt.verify(token,process.env.JWT_SECRET);next();}
  catch{return res.status(401).json({error:"Invalid or expired token"});}
}
export function requireAdmin(req,res,next){
  if(req.auth?.role!=="admin") return res.status(403).json({error:"Admin access required"});
  next();
}
