const {r,p,cors,auth}=require("../lib/redis");
module.exports=async(req,res)=>{if(cors(req,res))return;if(!auth(req,res))return;if(req.method!=="POST")return res.status(405).end();try{
const b=req.body||{},ch=b.changes||{},keys=Object.keys(ch).slice(0,400);let ver=+(await r(["GET","ver"]))||0,since=+b.since||0;
if(since>ver)since=0;
if(keys.length){ver=await r(["INCR","ver"]);const c=[];keys.forEach(k=>{c.push(["HSET","data",k,String(ch[k]).slice(0,200000)],["ZADD","log",String(ver),k])});await p(c)}
const out={};
if(ver>since){const ks=(await r(["ZRANGEBYSCORE","log",String(since+1),"+inf"])).filter(k=>!(k in ch));if(ks.length){const v=await r(["HMGET","data",...ks]);ks.forEach((k,i)=>out[k]=v[i])}}
res.json({ver,fields:out})}catch(e){res.status(500).json({error:e.message})}};
