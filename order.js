const {r,p,cors}=require("../lib/redis");
module.exports=async(req,res)=>{if(cors(req,res))return;if(req.method!=="POST")return res.status(405).end();try{
const b=req.body||{},t=String(b.table||"").replace(/\D/g,"").slice(0,3),it=Array.isArray(b.items)?b.items.slice(0,40):[];
if(!t||!it.length)return res.status(400).json({error:"Table and items are required"});
const k="rl:"+String(req.headers["x-forwarded-for"]||"x").split(",")[0],n=await r(["INCR",k]);if(n===1)await r(["EXPIRE",k,60]);
if(n>8)return res.status(429).json({error:"Too many orders, please ask our staff"});
const o={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),t:Date.now(),table:t,name:String(b.name||"").slice(0,40),note:String(b.note||"").slice(0,120),items:it.map(i=>({n:String(i.n).slice(0,60),sz:String(i.sz||"").slice(0,10),q:Math.min(20,Math.max(1,+i.q||1))}))};
const v=await r(["INCR","ver"]);await p([["HSET","data","o:"+o.id,JSON.stringify(o)],["ZADD","log",String(v),"o:"+o.id]]);res.json({ok:1,id:o.id})}catch(e){res.status(500).json({error:e.message})}};
