const send=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
const fail=(error,status=400)=>send({error},status);
export default {async fetch(req,env){
 const url=new URL(req.url);
 if(url.pathname!=='/duel')return env.ASSETS.fetch(req);
 if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json'))return fail('Invalid request');
 const raw=await req.text();if(raw.length>2400)return fail('Invalid packet');
 let q;try{q=JSON.parse(raw)}catch{return fail('Invalid packet')}
 if(!q||typeof q!=='object')return fail('Invalid packet');
 if(q.op!=='leave'&&q.version!==3)return fail('Refresh the page to update the game');
 const now=Date.now(),db=env.DB,sql=(s,...args)=>db.prepare(s).bind(...args);
 const token=crypto.randomUUID(),code=String(q.code||'').toUpperCase();
 if(q.op==='quick'){
  const id='!'+crypto.randomUUID().toUpperCase();
  // The claim and conditional insert run in one transaction so simultaneous arrivals pair.
  await db.batch([
   sql('DELETE FROM duels WHERE max(ta,coalesce(tb,0))<?',now-900000),
   sql("UPDATE duels SET b=?,tb=?,start=? WHERE code=(SELECT code FROM duels WHERE code LIKE '!%' AND closed=0 AND b IS NULL AND ta>? ORDER BY rowid LIMIT 1)",token,now,now+5000,now-6000),
   sql('INSERT INTO duels(code,a,ta) SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM duels WHERE b=?)',id,token,now,token)
  ]);
  const room=await sql('SELECT code FROM duels WHERE b=? OR a=?',token,token).first();
  return send({code:room.code,token,slot:room.code===id?0:1})
 }
 if(q.op==='create'){
  const id=Array.from(crypto.getRandomValues(new Uint8Array(6)),b=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b%32]).join('');
  await db.batch([sql('DELETE FROM duels WHERE max(ta,coalesce(tb,0))<?',now-900000),sql('INSERT INTO duels(code,a,ta) VALUES(?,?,?)',id,token,now)]);
  return send({code:id,token,slot:0})
 }
 if(!/^[A-Z2-9]{6}$/.test(code)&&!(q.op!=='join'&&/^![A-F0-9-]{36}$/.test(code)))return fail('Enter a six-character code');
 if(q.op==='join'){
  const row=await sql('UPDATE duels SET b=?,tb=?,start=? WHERE code=? AND b IS NULL AND ta>? AND closed=0 RETURNING start',token,now,now+5000,code,now-15000).first();
  return row?send({code,token,slot:1}):fail('Room unavailable or already full',409)
 }
 if(![0,1].includes(q.slot)||typeof q.token!=='string')return fail('Missing seat');
 const [me,them]=q.slot?['b','a']:['a','b'];
 if(q.op==='leave'){
  await sql('UPDATE duels SET closed=1 WHERE code=? AND '+me+'=?',code,q.token).run();return send({ok:true})
 }
 const p=q.p;
 if(q.op!=='sync'||!Array.isArray(p)||p.length!==16||!Array.isArray(p[15])||p[15].length!==8
  ||!p[15].every((v,i)=>Number.isInteger(v)&&v>=(i<5?0:-300000)&&v<=([1,4,10000,8,2][i]??300000))||!p.slice(0,14).every(Number.isFinite)
  ||![0,1,2].includes(p[9])||!Array.isArray(p[14])||!p[14].length||p[14].length>12
  ||!p[14].every(f=>Array.isArray(f)&&f.length===9&&f.every(n=>Number.isFinite(n)&&Math.abs(n)<1e10)&&f[7]>=0&&f[7]<=690)
  ||!p.slice(11,14).every(n=>Number.isInteger(n)&&n>=0&&n<=100)
  ||p[8]!==p[11]+p[12]+p[13]||p[8]>100)return fail('Refresh to update the game');
 const hits=p[8];
 const row=await sql(`UPDATE duels SET t${me}=?,p${me}=?,
 s${me}=CASE WHEN start<=? AND winner IS NULL THEN max(s${me},?) ELSE s${me} END,

 winner=CASE WHEN winner IS NOT NULL OR start IS NULL OR start>? THEN winner WHEN ?>=100 THEN ? END
 WHERE code=? AND ${me}=? AND closed=0 AND t${me}>?
 RETURNING start,p${them} AS peer,t${them} AS seen,sa,sb,winner`,now,JSON.stringify(q.p),now,hits,now,hits,q.slot,code,q.token,now-20000).first();
 if(!row||row.seen&&now-row.seen>15000)return fail('Room closed or opponent disconnected',410);
 return send({peer:row.peer?JSON.parse(row.peer):null,age:now-row.seen,wait:row.start===null?null:row.start-now,scores:[row.sa,row.sb],winner:row.winner})
}};
