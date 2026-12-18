const {r,cors}=require("../lib/redis");
module.exports=async(req,res)=>{if(cors(req,res))return;try{
const m=await r(["HGET","data","menu"]);if(!m)return res.status(404).json({error:"Menu not published yet"});
res.setHeader("Cache-Control","s-maxage=10");res.json(JSON.parse(m))}catch(e){res.status(500).json({error:e.message})}};
