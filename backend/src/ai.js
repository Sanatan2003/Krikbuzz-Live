const API="https://openrouter.ai/api/v1/chat/completions";
async function askModel(system,user){
  if(!process.env.OPENROUTER_API_KEY) return null;
  try{
    const r=await fetch(API,{method:"POST",headers:{
      "Authorization":`Bearer ${process.env.OPENROUTER_API_KEY}`,
      "Content-Type":"application/json","HTTP-Referer":"http://localhost:5173","X-Title":"Krikbuzz Live"
    },body:JSON.stringify({model:process.env.OPENROUTER_MODEL||"openai/gpt-4o-mini",
      temperature:0.2,messages:[{role:"system",content:system},{role:"user",content:user}]})});
    if(!r.ok) return null;
    const j=await r.json(); return j.choices?.[0]?.message?.content?.trim()||null;
  }catch{return null;}
}
export async function ballCommentary(ball){
  const prompt=JSON.stringify({innings:ball.innings,over:ball.over,ball:ball.ball,runs:ball.runs,
    extras:ball.extras,wicket:ball.wicket,batter:ball.batter,bowler:ball.bowler});
  return (await askModel("Write one short cricket commentary line using only the supplied delivery data. Do not add facts, player history, match situation or assumptions. Return only the line.",prompt))
    || (ball.wicket?"WICKET! A breakthrough on this delivery.":ball.totalRuns===0?"Dot ball, no runs added.":`${ball.totalRuns} run${ball.totalRuns===1?"":"s"} added from the delivery.`);
}
export async function moderateMessage(text){
  const result=await askModel("You are a strict cricket fan-chat safety moderator. Decide whether the message contains targeted abuse, hate, threats, sexual harassment or severe profanity. Reply with exactly ALLOW or BLOCK.",text);
  if(result) return !/BLOCK/i.test(result);
  return !/\b(fuck|shit|bitch|bastard|idiot|hate\s+you|kill\s+yourself)\b/i.test(text);
}
export async function matchAnswer(question,stats){
  const prompt=JSON.stringify({question,available_match_data:stats});
  return (await askModel("Answer only from the JSON match data provided. If the requested fact is absent, say: I can't answer that from the available match data. Never calculate or invent unsupported facts. Keep the answer concise.",prompt))
    || fallbackAnswer(question,stats);
}
function fallbackAnswer(q,s){
  const x=q.toLowerCase();
  if(x.includes("top scorer")||x.includes("most runs")) return s.topScorer?`${s.topScorer.name} is the top scorer with ${s.topScorer.runs} runs.`:"I can't answer that from the available match data.";
  if(x.includes("score")||x.includes("runs")||x.includes("wicket")) return `The demo score is ${s.runs}/${s.wickets} in ${s.overs} overs.`;
  if(x.includes("run rate")) return `The current run rate is ${s.runRate}.`;
  return "I can't answer that from the available match data.";
}
