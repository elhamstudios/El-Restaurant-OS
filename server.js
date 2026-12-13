// EL Restaurant OS - zero-dependency Node server (Node 18+). Env: GROQ_API_KEY, SECRET, PORT, DATA_DIR, GROQ_MODEL
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PORT=process.env.PORT||3000,KEY=process.env.GROQ_API_KEY,MODEL=process.env.GROQ_MODEL||'llama-3.3-70b-versatile';
const DIR=process.env.DATA_DIR||path.join(__dirname,'data');
const F=path.join(DIR,'db.json');
let db={restaurants:{},customers:[],orders:[],reviews:[],payments:[],passwordResets:[],deviceAccounts:{},staff:[],staffInvites:[],inventory:[],secret:crypto.randomBytes(32).toString('hex')};
let SECRET=process.env.SECRET||'';
// Storage: Supabase (free, persistent) when SUPABASE_URL + SUPABASE_KEY are set, otherwise a local file.
const SBU=(process.env.SUPABASE_URL||'').replace(/\/$/,''),SBK=process.env.SUPABASE_KEY,SB=SBU&&SBK;
const SH={apikey:SBK,Authorization:'Bearer '+SBK,'Content-Type':'application/json'};
let saving=false,dirty=false;
async function flush(){if(saving){dirty=true;return}saving=true;try{do{dirty=false;const r=await fetch(SBU+'/rest/v1/store',{method:'POST',headers:{...SH,Prefer:'resolution=merge-duplicates'},body:JSON.stringify({id:1,data:db})});if(!r.ok)console.error('Supabase save failed',r.status,await r.text())}while(dirty)}catch(e){console.error('Supabase save error',e.message)}finally{saving=false}}
const save=()=>{if(SB)return void flush();fs.mkdirSync(DIR,{recursive:true});fs.writeFileSync(F+'.tmp',JSON.stringify(db));fs.renameSync(F+'.tmp',F)};
async function init(){
  if(SB){const r=await fetch(SBU+'/rest/v1/store?id=eq.1&select=data',{headers:SH});if(!r.ok)throw new Error('Supabase load failed '+r.status+' '+await r.text());const j=await r.json();if(j[0]&&j[0].data)db={...db,...j[0].data}}
  else try{db={...db,...JSON.parse(fs.readFileSync(F,'utf8'))}}catch{}
  db.passwordResets=Array.isArray(db.passwordResets)?db.passwordResets:[];db.staff=Array.isArray(db.staff)?db.staff:[];db.staffInvites=Array.isArray(db.staffInvites)?db.staffInvites:[];db.payments=Array.isArray(db.payments)?db.payments:[];db.expenses=Array.isArray(db.expenses)?db.expenses:[];db.departments=Array.isArray(db.departments)?db.departments:[];db.positions=Array.isArray(db.positions)?db.positions:[];db.tasks=Array.isArray(db.tasks)?db.tasks:[];db.attendance=Array.isArray(db.attendance)?db.attendance:[];db.performanceReviews=Array.isArray(db.performanceReviews)?db.performanceReviews:[];db.messages=Array.isArray(db.messages)?db.messages:[];db.inventory=Array.isArray(db.inventory)?db.inventory:[];
  SECRET=SECRET||db.secret;save();
}
const id=()=>crypto.randomBytes(6).toString('hex');
const hashPw=(p,s=crypto.randomBytes(16).toString('hex'))=>s+':'+crypto.scryptSync(p,s,32).toString('hex');
const checkPw=(p,h)=>{const[s]=h.split(':');const a=Buffer.from(hashPw(p,s)),b=Buffer.from(h);return a.length===b.length&&crypto.timingSafeEqual(a,b)};
const sign=o=>{const b=Buffer.from(JSON.stringify(o)).toString('base64url');return b+'.'+crypto.createHmac('sha256',SECRET).update(b).digest('base64url')};
const verify=t=>{try{const[b,s]=t.split('.');if(s!==crypto.createHmac('sha256',SECRET).update(b).digest('base64url'))return null;const o=JSON.parse(Buffer.from(b,'base64url'));return o.exp>Date.now()?o:null}catch{return null}};
const slugify=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||'restaurant';
const str=(v,n=200)=>String(v??'').trim().slice(0,n);
const SA_MONTHLY_PRICE=Number(process.env.SA_MONTHLY_PRICE||299.99);
const INTL_MONTHLY_PRICE=Number(process.env.INTL_MONTHLY_PRICE||29.99);
const VALID_COUNTRY_CODES=new Set('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' '));
const pub=r=>({slug:r.slug,name:r.name,tagline:r.tagline,phone:r.phone,address:r.address,logo:r.logo,offer:r.offer,reviewUrl:r.reviewUrl,menu:r.menu,hours:r.hours||'',currency:r.currencySymbol||(r.countryCode==='ZA'?'R':'$'),currencySymbol:r.currencySymbol||(r.countryCode==='ZA'?'R':'$'),validDays:r.validDays||14,ordersOpen:r.ordersOpen!==false,referralReward:{type:r.referralReward?.type==='percent'?'percent':'fixed',value:Math.max(0,Number(r.referralReward?.value)||0)},accent:r.accent||'#f5b25a',accent2:r.accent2||'#e0452f',bg:r.bg||'#140b08'});
const hits={};const limited=(ip,n)=>{const k=ip+n,t=Date.now();hits[k]=(hits[k]||[]).filter(x=>t-x<60000);hits[k].push(t);return hits[k].length>n};
const body=req=>new Promise((res,rej)=>{let d='';req.on('data',c=>{d+=c;if(d.length>15e6){rej(new Error('Too large'));req.destroy()}});req.on('end',()=>{try{res(d?JSON.parse(d):{})}catch{rej(new Error('Bad JSON'))}})});
const out=(res,c,o)=>{if(res.headersSent)return res.end();res.writeHead(c,{'Content-Type':'application/json'});res.end(JSON.stringify(o))};
function deviceDetails(req){
  const ua=String(req.headers['user-agent']||'');
  const device=/iPhone|iPad|iPod/i.test(ua)?'iPhone/iPad':/Android/i.test(ua)?'Android':/Windows/i.test(ua)?'Windows':/Macintosh|Mac OS/i.test(ua)?'Mac':/Linux/i.test(ua)?'Linux':'Unknown';
  const browser=/Edg\//i.test(ua)?'Edge':/OPR\//i.test(ua)?'Opera':/Chrome\//i.test(ua)?'Chrome':/Firefox\//i.test(ua)?'Firefox':/Safari\//i.test(ua)?'Safari':'Unknown';
  return {device,browser};
}
function deviceOwnerConflict(raw,rid){
  if(!raw||typeof raw!=='string'||raw.length<16||raw.length>120)return true;
  const hash=crypto.createHash('sha256').update(raw).digest('hex');
  const known=(db.deviceAccounts||{})[hash]||[];
  return known.some(x=>x!==rid);
}
function recordDevice(r,raw){
  if(!raw||typeof raw!=='string'||raw.length<16||raw.length>120)return {repeat:false,count:0};
  const hash=crypto.createHash('sha256').update(raw).digest('hex');
  const accounts=db.deviceAccounts||(db.deviceAccounts={});
  const known=accounts[hash]||(accounts[hash]=[]);
  const repeat=known.some(x=>x!==r.id);
  if(!known.includes(r.id))known.push(r.id);
  r.deviceHash=hash;
  return {repeat,count:known.length};
}
async function discordAlert(content){
  const url=process.env.DISCORD_WEBHOOK_URL;
  if(!url)return;
  try{
    const rr=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content:content.slice(0,1900)})});
    if(!rr.ok)console.error('Discord alert failed:',rr.status);
  }catch(e){console.error('Discord alert error:',e.message)}
}
function subscriptionState(r){
  const now=Date.now(),status=String(r.subscriptionStatus||'trial').toLowerCase();
  const trialEndsAt=Number(r.trialEndsAt||((r.created||now)+30*864e5));
  const paidEndsAt=Number(r.subscriptionEndsAt||0);
  if((status==='active'||status==='paid')&&paidEndsAt>now)return {status:'active',access:true,endsAt:paidEndsAt,trialEndsAt};
  if(status==='trial'&&trialEndsAt>now)return {status:'trial',access:true,endsAt:trialEndsAt,trialEndsAt};
  return {status:'expired',access:false,endsAt:status==='trial'?trialEndsAt:paidEndsAt,trialEndsAt};
}
function requireSubscription(r){const sub=subscriptionState(r);if(!sub.access)throw Object.assign(new Error('Your free trial or paid subscription has ended. Please contact ELHAM to arrange payment and restore access.'),{code:402});return sub;}
const cleanMenu=m=>(Array.isArray(m)?m:[]).slice(0,300).map(i=>({name:str(i.name,80),price:Math.max(0,Number(i.price)||0),category:str(i.category,40)||'Menu',desc:str(i.desc,200),allergens:str(i.allergens,120),img:typeof i.img==='string'&&i.img.startsWith('data:image/')&&i.img.length<150000?i.img:''})).filter(i=>i.name);

async function chat(r,messages){
  if(!KEY)throw Object.assign(new Error('AI is not configured (missing GROQ_API_KEY)'),{code:503});
  const menu=r.menu.map(i=>`${i.name} | ${r.currency||'$'}${i.price} | ${i.category} | ${i.desc} | allergens/dietary: ${i.allergens||'not listed'}`).join('\n');
  const sys=`You are the friendly AI menu assistant for "${r.name}". ${r.tagline||''}
Answer ONLY from this menu. Never invent dishes, prices or allergen facts; if allergen info is not listed, say you are not sure and ask them to check with staff. Be brief (1-3 sentences). Suggest items by exact menu name.
Opening hours: ${r.hours||'not listed'}
MENU:\n${menu||'(menu not uploaded yet)'}
Reply ONLY as JSON: {"reply":"text","items":["exact item names you recommend"]}`;
  const msgs=(Array.isArray(messages)?messages:[]).slice(-10).map(m=>({role:m.role==='assistant'?'assistant':'user',content:str(m.content,500)}));
  const rr=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+KEY},body:JSON.stringify({model:MODEL,temperature:0.3,max_tokens:400,response_format:{type:'json_object'},messages:[{role:'system',content:sys},...msgs]})});
  if(!rr.ok)throw Object.assign(new Error('AI error '+rr.status),{code:502});
  const j=await rr.json();let o;try{o=JSON.parse(j.choices[0].message.content)}catch{o={reply:j.choices?.[0]?.message?.content||'Sorry, try again.',items:[]}}
  const names=new Set(r.menu.map(i=>i.name));
  return{reply:str(o.reply,800),items:(Array.isArray(o.items)?o.items:[]).filter(n=>names.has(n)).slice(0,6)};
}

const INDEX=[path.join(__dirname,'public','index.html'),path.join(__dirname,'index.html')].find(f=>fs.existsSync(f));
if(!INDEX)console.error('WARNING: index.html not found. Upload it to a folder named public (public/index.html).');
const server=http.createServer(async(req,res)=>{
  const u=new URL(req.url,'http://x'),p=u.pathname,ip=req.socket.remoteAddress;
  try{
    const ST={'/el-logo.jpg':'image/jpeg','/favicon.png':'image/png'};
    if(ST[p]){const f=[path.join(__dirname,'public',p),path.join(__dirname,p)].find(x=>fs.existsSync(x));if(f){const d=fs.readFileSync(f);res.writeHead(200,{'Content-Type':ST[p],'Cache-Control':'public,max-age=86400'});return res.end(d)}}
    if(p==='/team'||p==='/workspace'){const f=path.join(__dirname,'workspace.html');if(!fs.existsSync(f)){res.writeHead(404,{'Content-Type':'text/plain'});return res.end('Staff workspace is not installed')}res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','X-Content-Type-Options':'nosniff'});return res.end(fs.readFileSync(f))}
     if(p==='/organisation'){const f=path.join(__dirname,'organisation.html');if(!fs.existsSync(f)){res.writeHead(404,{'Content-Type':'text/plain'});return res.end('Organisational Centre is not installed')}res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','X-Content-Type-Options':'nosniff'});return res.end(fs.readFileSync(f))}
    const legalPages={'/privacy':'privacy.html','/terms':'terms.html','/refunds':'refunds.html'};
    if(legalPages[p]){const f=path.join(__dirname,'legal',legalPages[p]);if(!fs.existsSync(f)){res.writeHead(404,{'Content-Type':'text/plain'});return res.end('Legal page not found')}res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','X-Content-Type-Options':'nosniff'});return res.end(fs.readFileSync(f))}
    if(!p.startsWith('/api/')){if(!INDEX){res.writeHead(500,{'Content-Type':'text/plain'});return res.end('index.html not found on the server. In GitHub it must be at public/index.html')}const html=fs.readFileSync(INDEX);res.writeHead(200,{'Content-Type':'text/html'});return res.end(html)}
    const b=req.method==='GET'?{}:await body(req);
    const auth=()=>{const o=verify((req.headers.authorization||'').slice(7));const r=o&&db.restaurants[o.id];if(!r)throw Object.assign(new Error('Please sign in'),{code:401});if(r.deactivatedAt)throw Object.assign(new Error('This restaurant account has been deactivated. Contact ELHAM support.'),{code:403});if(!(p==='/api/me'&&req.method==='GET')&&!(p==='/api/me/delete'&&req.method==='POST'))requireSubscription(r);return r};
    const actor=()=>{const o=verify((req.headers.authorization||'').slice(7));if(!o)throw Object.assign(new Error('Please sign in'),{code:401});if(o.staff){const s=db.staff.find(x=>x.id===o.id&&x.rid===o.rid&&x.active!==false);const r=s&&db.restaurants[s.rid];if(!s||!r)throw Object.assign(new Error('Staff access has been revoked'),{code:401});if(r.deactivatedAt)throw Object.assign(new Error('This restaurant account has been deactivated. Contact ELHAM support.'),{code:403});requireSubscription(r);return{r,staff:s,role:s.role}}const r=db.restaurants[o.id];if(!r)throw Object.assign(new Error('Please sign in'),{code:401});if(r.deactivatedAt)throw Object.assign(new Error('This restaurant account has been deactivated. Contact ELHAM support.'),{code:403});requireSubscription(r);return{r,staff:null,role:'owner'}};
    const ownerOnly=()=>{const a=actor();if(a.role!=='owner')throw Object.assign(new Error('Only the restaurant owner can do that'),{code:403});return a.r};
    // ELHAM_ORG_V1: owner-configured organisation, tasks, attendance, reviews and internal messages.
    const orgCan=(a,key)=>{if(a.role==='owner')return true;if(!a.staff)return false;const position=db.positions.find(p=>p.id===a.staff.positionId&&p.rid===a.r.id);const permissions=position?.permissions||a.staff.permissions||{};return !!permissions[key]};
    const orgSafeStaff=(s,includeEmail=false)=>({id:s.id,name:s.name,...(includeEmail?{email:s.email}:{}),role:s.role,positionId:s.positionId||'',departmentId:s.departmentId||'',managerId:s.managerId||'',active:s.active!==false,permissions:s.permissions||{}});
    if(p==='/api/org/overview'&&req.method==='GET'){
      const a=actor(),rid=a.r.id,owner=a.role==='owner';
      if(owner&&!db.departments.some(x=>x.rid===rid)&&!db.positions.some(x=>x.rid===rid)){
        const defs=[
          ['General Management',['General Manager',{manageTasks:true,viewDepartment:true,viewAttendance:true,reviewPerformance:true,sendAnnouncements:true,manageOrders:true,manageKitchen:true,manageMenu:true,manageStock:true}]],
          ['Finance',['Finance Manager',{manageTasks:true,viewDepartment:true,viewAttendance:true,reviewPerformance:true,viewFinance:true,manageFinance:true}],['Accountant',{viewFinance:true}]],
          ['Operations',['Operations Manager',{manageTasks:true,viewDepartment:true,viewAttendance:true,reviewPerformance:true,sendAnnouncements:true,manageOrders:true,manageStock:true}],['Restaurant Supervisor',{manageTasks:true,viewDepartment:true,manageOrders:true}]],
          ['Kitchen',['Head Chef',{manageTasks:true,viewDepartment:true,manageOrders:true,manageKitchen:true}],['Sous Chef',{manageOrders:true,manageKitchen:true}],['Chef',{manageOrders:true,manageKitchen:true}],['Kitchen Assistant',{manageOrders:true,manageKitchen:true}]],
          ['Human Resources',['HR Manager',{manageTasks:true,viewDepartment:true,viewAttendance:true,reviewPerformance:true}],['HR Officer',{viewAttendance:true}]],
          ['Marketing',['Marketing Manager',{manageTasks:true,viewDepartment:true}],['Marketing Assistant',{manageTasks:true}]],
          ['Stock',['Stock Manager',{manageTasks:true,viewDepartment:true,manageStock:true}],['Storekeeper',{manageStock:true}]],
          ['Front of House',['Receptionist',{manageOrders:true}],['Waiter',{manageOrders:true}]],
          ['Cleaning',['Cleaning Supervisor',{manageTasks:true,viewDepartment:true}],['Cleaner',{}]]
        ];
        for(const def of defs){const d={id:id(),rid,name:def[0],created:Date.now()};db.departments.push(d);for(const item of def.slice(1)){db.positions.push({id:id(),rid,name:item[0],departmentId:d.id,permissions:item[1],created:Date.now()})}}
        save();
      }
      const staff=db.staff.filter(x=>x.rid===rid&&x.active!==false);
      const visibleStaff=owner?staff:staff.filter(x=>x.id===a.staff.id||x.managerId===a.staff.id||(a.staff.departmentId&&x.departmentId===a.staff.departmentId&&orgCan(a,'viewDepartment')));
      const visibleIds=new Set(visibleStaff.map(x=>x.id));
      const tasks=db.tasks.filter(x=>x.rid===rid&&(owner||x.assignedTo===a.staff.id||x.createdBy===a.staff.id||(orgCan(a,'manageTasks')&&staff.some(st=>st.id===x.assignedTo&&st.managerId===a.staff.id))));
      const attendance=db.attendance.filter(x=>x.rid===rid&&(owner||x.staffId===a.staff.id||(orgCan(a,'viewAttendance')&&staff.some(st=>st.id===x.staffId&&st.managerId===a.staff.id))));
      const reviews=db.performanceReviews.filter(x=>x.rid===rid&&(owner||x.staffId===a.staff.id||(orgCan(a,'reviewPerformance')&&staff.some(st=>st.id===x.staffId&&st.managerId===a.staff.id))));
      const messages=db.messages.filter(x=>x.rid===rid&&(owner||x.fromId===a.staff.id||x.toId===a.staff.id||(x.announcement&&!x.departmentId&&!x.toId)||(x.departmentId&&x.departmentId===a.staff.departmentId)));
      return out(res,200,{owner,me:owner?{id:rid,name:a.r.name,role:'owner'}:orgSafeStaff(a.staff),departments:db.departments.filter(x=>x.rid===rid),positions:db.positions.filter(x=>x.rid===rid),staff:visibleStaff.map(s=>orgSafeStaff(s,owner)),tasks,attendance,reviews,messages});
    }
    if(p==='/api/org/department'&&req.method==='POST'){
      const r=ownerOnly(),name=str(b.name,60);if(!name)throw new Error('Enter a department name');
      if(db.departments.some(x=>x.rid===r.id&&x.name.toLowerCase()===name.toLowerCase()))throw new Error('That department already exists');
      const d={id:id(),rid:r.id,name,created:Date.now()};db.departments.push(d);save();return out(res,200,{department:d});
    }
    if(p==='/api/org/position'&&req.method==='POST'){
      const r=ownerOnly(),name=str(b.name,60),departmentId=str(b.departmentId,40);
      if(!name)throw new Error('Enter a position title');
      if(departmentId&&!db.departments.some(x=>x.id===departmentId&&x.rid===r.id))throw new Error('Choose a valid department');
      const allowed=['manageTasks','viewDepartment','viewAttendance','reviewPerformance','sendAnnouncements','manageOrders','manageKitchen','manageMenu','viewFinance','manageFinance','manageStock'];
      const permissions={};allowed.forEach(k=>permissions[k]=!!(b.permissions&&b.permissions[k]));
      const p0={id:id(),rid:r.id,name,departmentId,permissions,created:Date.now()};db.positions.push(p0);save();return out(res,200,{position:p0});
    }
    if(p==='/api/org/invite'&&req.method==='POST'){
      const r=ownerOnly();if(limited(ip,20))throw Object.assign(new Error('Too many attempts'),{code:429});
      const name=str(b.name,60),email=str(b.email,100).toLowerCase(),positionId=str(b.positionId,40),managerId=str(b.managerId,40);
      const position=db.positions.find(x=>x.id===positionId&&x.rid===r.id);
      if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!position)throw new Error('Enter a name, valid email and choose a position');
      if(managerId&&!db.staff.some(x=>x.id===managerId&&x.rid===r.id&&x.active!==false))throw new Error('Choose a valid reporting manager');
      if(db.staff.some(x=>x.email===email&&x.active!==false))throw new Error('This email already has an active staff account');
      db.staffInvites=db.staffInvites.filter(i=>!(i.rid===r.id&&i.email===email&&i.usedAt===null));
      const token=crypto.randomBytes(32).toString('hex'),invite={id:id(),rid:r.id,name,email,role:position.name,positionId,departmentId:position.departmentId||'',managerId,permissions:{...position.permissions},tokenHash:crypto.createHash('sha256').update(token).digest('hex'),created:Date.now(),expires:Date.now()+72*3600e3,usedAt:null};
      db.staffInvites.push(invite);save();const base=(process.env.APP_URL||'https://el-restaurant-os.onrender.com').replace(/\/$/,'');
      return out(res,200,{ok:true,link:base+'/join?token='+token,expires:invite.expires});
    }
    if(p==='/api/org/staff/update'&&req.method==='POST'){
      const r=ownerOnly(),s=db.staff.find(x=>x.id===str(b.id,40)&&x.rid===r.id);if(!s)throw Object.assign(new Error('Staff member not found'),{code:404});
      const position=db.positions.find(x=>x.id===str(b.positionId,40)&&x.rid===r.id);
      if(!position)throw new Error('Choose a valid position');
      const managerId=str(b.managerId,40);if(managerId&&(managerId===s.id||!db.staff.some(x=>x.id===managerId&&x.rid===r.id&&x.active!==false)))throw new Error('Choose a valid reporting manager');
      let ancestor=managerId,steps=0;while(ancestor&&steps++<db.staff.length){if(ancestor===s.id)throw new Error('This reporting change would create a management loop');ancestor=db.staff.find(x=>x.id===ancestor&&x.rid===r.id)?.managerId||''}
      s.name=str(b.name,60)||s.name;s.role=position.name;s.positionId=position.id;s.departmentId=position.departmentId||'';s.managerId=managerId;s.permissions={...position.permissions};save();return out(res,200,{ok:true});
    }
    if(p==='/api/org/task'&&req.method==='POST'){
      const a=actor();if(!orgCan(a,'manageTasks'))throw Object.assign(new Error('You do not have permission to assign tasks'),{code:403});
      const title=str(b.title,120),description=str(b.description,600),assignedTo=str(b.assignedTo,40),priority=['low','normal','high','urgent'].includes(b.priority)?b.priority:'normal';
      const target=db.staff.find(x=>x.id===assignedTo&&x.rid===a.r.id&&x.active!==false);if(!title||!target)throw new Error('Enter a task and choose an active employee');
      if(a.role!=='owner'&&target.managerId!==a.staff.id)throw Object.assign(new Error('You can only assign tasks to your direct reports'),{code:403});
      const task={id:id(),rid:a.r.id,title,description,assignedTo,createdBy:a.staff?.id||'owner',createdByName:a.staff?.name||a.r.name,status:'pending',priority,dueAt:Number(b.dueAt)||null,created:Date.now(),updated:Date.now()};
      db.tasks.push(task);save();return out(res,200,{task});
    }
    if(p==='/api/org/task/update'&&req.method==='POST'){
      const a=actor(),task=db.tasks.find(x=>x.id===str(b.id,40)&&x.rid===a.r.id);if(!task)throw Object.assign(new Error('Task not found'),{code:404});
      const isAssignee=a.staff&&task.assignedTo===a.staff.id,canManage=orgCan(a,'manageTasks')&&(a.role==='owner'||task.createdBy===a.staff.id);
      if(!isAssignee&&!canManage)throw Object.assign(new Error('You cannot update this task'),{code:403});
      if(!['pending','in_progress','completed'].includes(b.status))throw new Error('Invalid task status');
      task.status=b.status;task.updated=Date.now();if(b.status==='completed'){task.completedAt=Date.now();task.completedBy=a.staff?.id||'owner'}else{delete task.completedAt;delete task.completedBy}
      save();return out(res,200,{task});
    }
    if(p==='/api/org/attendance'&&req.method==='POST'){
      const a=actor();if(a.role==='owner')throw new Error('Employees must record their own attendance');
      const action=b.action==='clock_out'?'clock_out':b.action==='clock_in'?'clock_in':'';
      if(!action)throw new Error('Choose clock in or clock out');
      let open=db.attendance.find(x=>x.rid===a.r.id&&x.staffId===a.staff.id&&!x.clockOut);
      if(action==='clock_in'){if(open)throw new Error('You are already clocked in');open={id:id(),rid:a.r.id,staffId:a.staff.id,staffName:a.staff.name,clockIn:Date.now(),clockOut:null};db.attendance.push(open)}
      else {if(!open)throw new Error('You are not currently clocked in');open.clockOut=Date.now()}
      save();return out(res,200,{attendance:open});
    }
    if(p==='/api/org/review'&&req.method==='POST'){
      const a=actor();if(!orgCan(a,'reviewPerformance'))throw Object.assign(new Error('You do not have permission to submit performance reviews'),{code:403});
      const staffId=str(b.staffId,40),target=db.staff.find(x=>x.id===staffId&&x.rid===a.r.id&&x.active!==false);
      if(!target)throw new Error('Choose an active employee');
      if(a.role!=='owner'&&target.managerId!==a.staff.id)throw Object.assign(new Error('You can only review your direct reports'),{code:403});
      const rating=Number(b.rating);if(!Number.isInteger(rating)||rating<1||rating>5)throw new Error('Choose a rating from 1 to 5');
      const review={id:id(),rid:a.r.id,staffId,reviewerId:a.staff?.id||'owner',reviewerName:a.staff?.name||a.r.name,rating,notes:str(b.notes,1000),created:Date.now()};
      db.performanceReviews.push(review);save();return out(res,200,{review});
    }
    if(p==='/api/org/message'&&req.method==='POST'){
      const a=actor(),bodyText=str(b.text,1500),toId=str(b.toId,40),departmentId=str(b.departmentId,40),announcement=!!b.announcement;
      if(!bodyText)throw new Error('Write a message first');
      if(toId&&departmentId)throw new Error('Choose one recipient or one department, not both');
      if(announcement&&a.role!=='owner'&&!orgCan(a,'sendAnnouncements'))throw Object.assign(new Error('You cannot send announcements'),{code:403});
      if(toId&&!db.staff.some(x=>x.id===toId&&x.rid===a.r.id&&x.active!==false))throw new Error('Choose a valid recipient');
      if(departmentId&&!db.departments.some(x=>x.id===departmentId&&x.rid===a.r.id))throw new Error('Choose a valid department');
      if(a.role!=='owner'&&departmentId&&departmentId!==a.staff.departmentId)throw Object.assign(new Error('You can only message your own department'),{code:403});
      if(!toId&&!departmentId&&!announcement)throw new Error('Choose a direct recipient or department, or mark this as an announcement');
      const msg={id:id(),rid:a.r.id,fromId:a.staff?.id||'owner',fromName:a.staff?.name||a.r.name,toId,departmentId,text:bodyText,announcement,created:Date.now()};
      db.messages.push(msg);save();return out(res,200,{message:msg});
    }

    // ELHAM_ROLE_WORKSPACE_V1: permission-scoped employee dashboards.
    if(p==='/api/workspace/overview'&&req.method==='GET'){
      const a=actor();if(!a.staff)throw Object.assign(new Error('This workspace is for employees'),{code:403});
      const permissions={...(db.positions.find(x=>x.id===a.staff.positionId&&x.rid===a.r.id)?.permissions||a.staff.permissions||{})};if(a.staff.role==='chef'){permissions.manageOrders=true;permissions.manageKitchen=true}if(a.staff.role==='reception'){permissions.manageOrders=true}
      const orders=(permissions.manageOrders||permissions.manageKitchen)?db.orders.filter(o=>o.rid===a.r.id).slice().reverse().slice(0,100).map(o=>({id:o.id,customer:permissions.manageOrders?o.customer:'',phone:permissions.manageOrders?o.phone:'',table:o.table,note:o.note,items:o.items,status:o.status,preparedBy:o.preparedBy||'',created:o.created})):[];
      const completed=db.orders.filter(o=>o.rid===a.r.id&&o.status==='done');
      const finance=permissions.viewFinance?{income:Number(completed.reduce((n,o)=>n+(Number(o.total)||0),0).toFixed(2)),expenses:db.expenses.filter(x=>x.rid===a.r.id).slice().sort((x,y)=>(y.created||0)-(x.created||0))}:null;
      return out(res,200,{staff:orgSafeStaff(a.staff),restaurant:{name:a.r.name,logo:a.r.logo,currency:a.r.currency||String.fromCharCode(36)},permissions,orders,finance,menu:permissions.manageMenu?(a.r.menu||[]):null,stock:permissions.manageStock?db.inventory.filter(x=>x.rid===a.r.id):null});
    }
    if(p==='/api/workspace/expense'&&req.method==='POST'){
      const a=actor();if(!a.staff||!orgCan(a,'manageFinance'))throw Object.assign(new Error('You do not have permission to record expenses'),{code:403});
      const categories=['Stock & ingredients','Staff wages','Rent','Electricity & water','Transport','Equipment & repairs','Marketing','Other'];
      const category=str(b.category,60),description=str(b.description,160),paidTo=str(b.paidTo,100),amount=Number(b.amount),date=str(b.date,10);
      if(!categories.includes(category)||!description||!Number.isFinite(amount)||amount<=0||amount>100000000||!/^\d{4}-\d{2}-\d{2}$/.test(date))throw new Error('Enter a valid expense');
      const expense={id:id(),rid:a.r.id,category,description,paidTo,amount:Number(amount.toFixed(2)),date,created:Date.now(),recordedBy:a.staff.name};
      db.expenses.push(expense);save();return out(res,200,{ok:true,expense});
    }
    if(p==='/api/workspace/menu'&&req.method==='POST'){
      const a=actor();if(!a.staff||!orgCan(a,'manageMenu'))throw Object.assign(new Error('You do not have permission to manage the menu'),{code:403});
      if(!Array.isArray(b.menu))throw new Error('Menu must be a list');a.r.menu=cleanMenu(b.menu);save();return out(res,200,{ok:true,menu:a.r.menu});
    }
    if(p==='/api/workspace/stock'&&req.method==='POST'){
      const a=actor();if(!a.staff||!orgCan(a,'manageStock'))throw Object.assign(new Error('You do not have permission to manage stock'),{code:403});
      const name=str(b.name,100),unit=str(b.unit,24)||'units',quantity=Number(b.quantity),minimum=Number(b.minimum)||0;
      if(!name||!Number.isFinite(quantity)||quantity<0||!Number.isFinite(minimum)||minimum<0)throw new Error('Enter a valid stock item and quantity');
      if(b.id){const item=db.inventory.find(x=>x.id===str(b.id,40)&&x.rid===a.r.id);if(!item)throw Object.assign(new Error('Stock item not found'),{code:404});item.name=name;item.unit=unit;item.quantity=quantity;item.minimum=minimum;item.updated=Date.now();save();return out(res,200,{item});}
      const item={id:id(),rid:a.r.id,name,unit,quantity,minimum,created:Date.now()};db.inventory.push(item);save();return out(res,200,{item});
    }
    if(p==='/api/workspace/stock/delete'&&req.method==='POST'){
      const a=actor();if(!orgCan(a,'manageStock'))throw Object.assign(new Error('You do not have permission to manage stock'),{code:403});
      const i=db.inventory.findIndex(x=>x.id===str(b.id,40)&&x.rid===a.r.id);if(i<0)throw Object.assign(new Error('Stock item not found'),{code:404});db.inventory.splice(i,1);save();return out(res,200,{ok:true});
    }
    if(p==='/api/founder/login'&&req.method==='POST'){
      if(limited(ip,5))throw Object.assign(new Error('Too many attempts. Please wait a minute.'),{code:429});
      const configured=process.env.FOUNDER_PASSWORD;
      if(!configured)throw Object.assign(new Error('Founder access is not configured on the server'),{code:503});
      const supplied=String(b.pin||''),a=Buffer.from(supplied),z=Buffer.from(configured);
      if(!supplied||a.length!==z.length||!crypto.timingSafeEqual(a,z))throw Object.assign(new Error('Incorrect founder PIN'),{code:401});
      return out(res,200,{token:sign({role:'founder',exp:Date.now()+12*3600e3})});
    }
    if(p==='/api/founder/overview'&&req.method==='GET'){
      const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');
      const founder=verify(token);
      if(!founder||founder.role!=='founder')throw Object.assign(new Error('Founder sign-in required'),{code:401});
      const now=Date.now(),restaurants=Object.values(db.restaurants).map(r=>{
        const status=String(r.subscriptionStatus||'trial').toLowerCase();
        const deactivated=!!r.deactivatedAt;
        const trialEndsAt=Number(r.trialEndsAt||((r.created||now)+30*864e5));
        const sub=subscriptionState(r),paid=sub.status==='active';
        const inTrial=sub.status==='trial';
        return {id:r.id,name:r.name||'Unnamed restaurant',slug:r.slug||'',email:r.email||'',countryCode:r.countryCode||'',created:r.created||null,subscriptionStatus:deactivated?'deactivated':paid?'active':inTrial?'trial':'expired/inactive',deactivated,trialEndsAt,subscriptionEndsAt:r.subscriptionEndsAt||null,monthlyPrice:r.monthlyPrice??null,currencyCode:r.currencyCode||''};
      }).sort((a,b)=>(b.created||0)-(a.created||0));
      const payments=(Array.isArray(db.payments)?db.payments:[]).slice().sort((a,b)=>(b.receivedAt||0)-(a.receivedAt||0));
      const revenue={};payments.forEach(p=>{const c=p.currencyCode||'UNKNOWN';revenue[c]=(revenue[c]||0)+Number(p.amount||0)});
      return out(res,200,{stats:{total:restaurants.length,active:restaurants.filter(r=>r.subscriptionStatus==='active').length,trials:restaurants.filter(r=>r.subscriptionStatus==='trial').length,expired:restaurants.filter(r=>r.subscriptionStatus==='expired/inactive').length,deactivated:restaurants.filter(r=>r.deactivated).length},restaurants,payments,revenue});
    }
    if(p==='/api/founder/payment'&&req.method==='POST'){
      const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');
      const founder=verify(token);
      if(!founder||founder.role!=='founder')throw Object.assign(new Error('Founder sign-in required'),{code:401});
      const restaurantId=str(b.restaurantId,40),r=db.restaurants[restaurantId];
      if(!r)throw Object.assign(new Error('Choose a valid restaurant'),{code:404});
      const amount=Number(b.amount),reference=str(b.reference,100),note=str(b.note,240);
      if(!Number.isFinite(amount)||amount<=0||amount>100000000)throw new Error('Enter a valid payment amount');
      if(!reference)throw new Error('Enter the payment reference');
      if(db.payments.some(x=>String(x.reference||'').toLowerCase()===reference.toLowerCase()))throw Object.assign(new Error('That payment reference has already been recorded'),{code:409});
      const currencyCode=r.currencyCode||'USD',expected=Number(r.monthlyPrice??(r.countryCode==='ZA'?SA_MONTHLY_PRICE:INTL_MONTHLY_PRICE));
      const symbol=r.currencySymbol||(currencyCode==='ZAR'?"R":"$");
      if(Math.abs(amount-expected)>0.01)throw Object.assign(new Error("The recorded amount must match this restaurant's monthly subscription price ("+symbol+expected.toFixed(2)+")."),{code:400});
      const payment={id:id(),restaurantId:r.id,restaurantName:r.name||'Unnamed restaurant',email:r.email||'',amount:Number(amount.toFixed(2)),currencyCode,reference,note,receivedAt:Date.now()};
      const now=Date.now(),currentEnd=Number(r.subscriptionEndsAt||0);r.subscriptionStatus='active';r.subscriptionStartedAt=now;r.subscriptionEndsAt=Math.max(now,currentEnd)+30*864e5;
      db.payments.push(payment);save();return out(res,200,{ok:true,payment,subscriptionStatus:r.subscriptionStatus,subscriptionEndsAt:r.subscriptionEndsAt});
    }
    if(p==='/api/founder/restaurant-status'&&req.method==='POST'){
      const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');
      const founder=verify(token);
      if(!founder||founder.role!=='founder')throw Object.assign(new Error('Founder sign-in required'),{code:401});
      const restaurantId=str(b.restaurantId,40),r=db.restaurants[restaurantId];
      if(!r)throw Object.assign(new Error('Restaurant not found'),{code:404});
      if(!['deactivate','activate'].includes(b.action))throw new Error('Choose deactivate or activate');
      if(b.action==='deactivate'){r.deactivatedAt=r.deactivatedAt||Date.now();r.deactivatedBy='founder';}
      else {delete r.deactivatedAt;delete r.deactivatedBy;}
      save();return out(res,200,{ok:true,deactivated:!!r.deactivatedAt});
    }
    let m;
    if(p==='/api/signup'&&req.method==='POST'){
      if(limited(ip,10))throw Object.assign(new Error('Too many attempts'),{code:429});
      const email=str(b.email).toLowerCase(),name=str(b.name,60),pw=String(b.password||''),pin=String(b.recoveryPin||''),country=str(b.country,2).toUpperCase();
      if(!/^\S+@\S+\.\S+$/.test(email)||!name||pw.length<8||!/^\d{8}$/.test(pin))throw new Error('Enter restaurant name, valid email, a password of 8+ characters and an 8-digit recovery PIN');
      if(!VALID_COUNTRY_CODES.has(country))throw new Error('Please choose a valid country before creating your restaurant account');
      if(Object.values(db.restaurants).some(r=>r.email===email))throw new Error('Email already registered');
      let slug=slugify(name);while(Object.values(db.restaurants).some(r=>r.slug===slug))slug+='-'+id().slice(0,3);
      const trialStartedAt=Date.now(),isSouthAfrica=country==='ZA';
      const r={id:id(),slug,email,pw:hashPw(pw),recoveryPinHash:hashPw(pin),name,tagline:'',phone:'',address:'',logo:'',offer:'Free Appetizer',reviewUrl:'',menu:[],countryCode:country,currencyCode:isSouthAfrica?'ZAR':'USD',currencySymbol:isSouthAfrica?'R':'$',monthlyPrice:isSouthAfrica?SA_MONTHLY_PRICE:INTL_MONTHLY_PRICE,trialStartedAt,trialEndsAt:trialStartedAt+30*864e5,subscriptionStatus:'trial',created:trialStartedAt};
      db.restaurants[r.id]=r;
      const dev=recordDevice(r,b.deviceId),info=deviceDetails(req);
      save();
      await discordAlert('🆕 **New restaurant registered**\nRestaurant: '+r.name+'\nDevice: '+info.device+'\nBrowser: '+info.browser+'\nRepeated device across accounts: '+(dev.repeat?'⚠️ YES':'No')+'\nAccounts seen on this browser: '+dev.count);
      return out(res,200,{token:sign({id:r.id,exp:Date.now()+30*864e5})});
    }
    if(p==='/api/login'&&req.method==='POST'){
      if(limited(ip,10))throw Object.assign(new Error('Too many attempts'),{code:429});
      const r=Object.values(db.restaurants).find(r=>r.email===str(b.email).toLowerCase());
      if(!r||!checkPw(String(b.password||''),r.pw))throw new Error('Wrong email or password');
      if(r.deactivatedAt)throw Object.assign(new Error('This restaurant account has been deactivated. Contact ELHAM support.'),{code:403});
      const dev=recordDevice(r,b.deviceId),info=deviceDetails(req);
      save();
      await discordAlert('🔐 **Restaurant login**\nRestaurant: '+r.name+'\nDevice: '+info.device+'\nBrowser: '+info.browser+'\nRepeated device across accounts: '+(dev.repeat?'⚠️ YES':'No')+'\nAccounts seen on this browser: '+dev.count+'\nTime: '+new Date().toLocaleString('en-ZA',{timeZone:'Africa/Johannesburg'}));
      return out(res,200,{token:sign({id:r.id,exp:Date.now()+30*864e5})});
    }

    if(p==='/api/me/recovery-pin'&&req.method==='POST'){
      const r=ownerOnly(),current=String(b.currentPassword||''),pin=String(b.pin||''),confirm=String(b.confirmPin||'');
      if(!checkPw(current,r.pw))throw Object.assign(new Error('Your current password is incorrect.'),{code:401});
      if(!/^\d{8}$/.test(pin))throw new Error('Your recovery PIN must contain exactly 8 digits.');
      if(pin!==confirm)throw new Error('The recovery PINs do not match.');
      r.recoveryPinHash=hashPw(pin);save();return out(res,200,{ok:true,message:'Recovery PIN saved securely.'});
    }
    if(p==='/api/password/reset'&&req.method==='POST'){
      if(limited(ip,8))throw Object.assign(new Error('Too many attempts. Please wait a minute and try again.'),{code:429});
      const email=str(b.email,100).toLowerCase(),pin=String(b.pin||''),pw=String(b.password||''),confirm=String(b.confirmPassword||'');
      if(!/^\\S+@\\S+\\.\\S+$/.test(email)||!/^\\d{8}$/.test(pin))throw Object.assign(new Error('Enter your registered email and 8-digit recovery PIN.'),{code:400});
      if(pw.length<8)throw new Error('Your new password must be at least 8 characters.');
      if(pw!==confirm)throw new Error('The passwords do not match.');
      const r=Object.values(db.restaurants).find(x=>x.email===email);
      if(!r||r.deactivatedAt||!r.recoveryPinHash||!checkPw(pin,r.recoveryPinHash))throw Object.assign(new Error('The email or recovery PIN is incorrect, or a recovery PIN has not been set.'),{code:400});
      r.pw=hashPw(pw);db.passwordResets=db.passwordResets.filter(x=>x.rid!==r.id);save();
      return out(res,200,{ok:true});
    }
    if(p==='/api/staff/invite'&&req.method==='GET'){
      const token=str(u.searchParams.get('token'),120),hash=crypto.createHash('sha256').update(token).digest('hex');
      const inv=db.staffInvites.find(x=>x.tokenHash===hash&&x.usedAt===null&&x.expires>Date.now());
      const r=inv&&db.restaurants[inv.rid];if(!inv||!r)throw Object.assign(new Error('This invitation is invalid, expired or already used'),{code:410});
      if(r.deactivatedAt)throw Object.assign(new Error('This restaurant account is deactivated. New staff cannot join.'),{code:403});
      return out(res,200,{name:inv.name,email:inv.email,role:inv.role,restaurant:r.name,owner:r.name,expires:inv.expires});
    }
    if(p==='/api/staff/accept'&&req.method==='POST'){
      if(limited(ip,8))throw Object.assign(new Error('Too many attempts'),{code:429});
      const token=str(b.token,120),pw=String(b.password||''),hash=crypto.createHash('sha256').update(token).digest('hex');
      const inv=db.staffInvites.find(x=>x.tokenHash===hash&&x.usedAt===null&&x.expires>Date.now());
      const r=inv&&db.restaurants[inv.rid];if(!inv||!r)throw Object.assign(new Error('This invitation is invalid, expired or already used'),{code:410});
      if(pw.length<8)throw new Error('Password must be at least 8 characters');
      if(db.staff.some(s=>s.email===inv.email&&s.active!==false))throw new Error('An active staff account already uses this email');
      const s={id:id(),rid:r.id,name:inv.name,email:inv.email,role:inv.role,positionId:inv.positionId||'',departmentId:inv.departmentId||'',managerId:inv.managerId||'',permissions:inv.permissions||{},pw:hashPw(pw),active:true,created:Date.now()};
      db.staff.push(s);inv.usedAt=Date.now();save();
      return out(res,200,{token:sign({staff:true,id:s.id,rid:r.id,exp:Date.now()+30*864e5})});
    }
    if(p==='/api/team/login'&&req.method==='POST'){
      if(limited(ip,10))throw Object.assign(new Error('Too many attempts'),{code:429});
      const email=str(b.email,100).toLowerCase(),s=db.staff.find(x=>x.email===email&&x.active!==false);
      if(!s||!checkPw(String(b.password||''),s.pw))throw new Error('Wrong email or password');
      if(db.restaurants[s.rid]?.deactivatedAt)throw Object.assign(new Error('This restaurant account has been deactivated. Contact ELHAM support.'),{code:403});
      return out(res,200,{token:sign({staff:true,id:s.id,rid:s.rid,exp:Date.now()+30*864e5})});
    }
    if(p==='/api/team/me'&&req.method==='GET'){
      const a=actor();if(a.role==='owner')throw Object.assign(new Error('This is a staff-only page'),{code:403});
      return out(res,200,{staff:{id:a.staff.id,name:a.staff.name,email:a.staff.email,role:a.role,positionId:a.staff.positionId||'',departmentId:a.staff.departmentId||'',permissions:db.positions.find(p=>p.id===a.staff.positionId&&p.rid===a.r.id)?.permissions||a.staff.permissions||{}},restaurant:{name:a.r.name,logo:a.r.logo,currency:a.r.currency||'$'}});
    }
    if(p==='/api/team/data'&&req.method==='GET'){
      const a=actor();if(a.role==='owner')throw Object.assign(new Error('This is a staff-only page'),{code:403});
      if(!orgCan(a,'manageOrders')&&!orgCan(a,'manageKitchen')&&a.role!=='chef'&&a.role!=='reception')throw Object.assign(new Error('Your position does not have order access'),{code:403});
      const orders=db.orders.filter(o=>o.rid===a.r.id).reverse().slice(0,150).map(o=>({id:o.id,customer:a.role==='reception'?o.customer:'',phone:a.role==='reception'?o.phone:'',table:o.table,note:o.note,items:o.items,status:o.status,preparedBy:o.preparedBy||'',preparedAt:o.preparedAt||null,created:o.created}));
      return out(res,200,{orders});
    }
    if(p==='/api/team/item'&&req.method==='POST'){
      const a=actor();if(a.role!=='chef'&&!orgCan(a,'manageKitchen'))throw Object.assign(new Error('Your position does not have kitchen preparation access'),{code:403});
      const o=db.orders.find(x=>x.id===b.id&&x.rid===a.r.id);if(!o)throw Object.assign(new Error('Order not found'),{code:404});
      const index=Number(b.itemIndex);if(!Number.isInteger(index)||index<0||index>=o.items.length)throw new Error('Dish not found');
      const item=o.items[index];item.preparedBy=a.staff.name;item.preparedById=a.staff.id;item.preparedAt=Date.now();save();return out(res,200,{ok:true});
    }
    if(p==='/api/team/order'&&req.method==='POST'){
      const a=actor();if(a.role!=='chef'&&!orgCan(a,'manageKitchen'))throw Object.assign(new Error('Your position does not have kitchen order access'),{code:403});
      const o=db.orders.find(x=>x.id===b.id&&x.rid===a.r.id);if(!o)throw Object.assign(new Error('Order not found'),{code:404});
      if(!['new','preparing','done'].includes(b.status))throw new Error('Invalid order status');
      o.status=b.status;o.updated=Date.now();o.updatedBy=a.staff.name;if(b.status==='done'){o.preparedBy=a.staff.name;o.preparedById=a.staff.id;o.preparedAt=Date.now();}save();return out(res,200,{ok:true});
    }
    if(p==='/api/me/staff'&&req.method==='GET'){
      const r=ownerOnly();
      return out(res,200,{staff:db.staff.filter(s=>s.rid===r.id).map(s=>({id:s.id,name:s.name,email:s.email,role:s.role,positionId:s.positionId||'',departmentId:s.departmentId||'',managerId:s.managerId||'',permissions:s.permissions||{},active:s.active!==false,created:s.created})),invites:db.staffInvites.filter(i=>i.rid===r.id&&i.usedAt===null&&i.expires>Date.now()).map(i=>({id:i.id,name:i.name,email:i.email,role:i.role,positionId:i.positionId||'',departmentId:i.departmentId||'',managerId:i.managerId||'',expires:i.expires}))});
    }
    if(p==='/api/me/staff/invite'&&req.method==='POST'){
      const r=ownerOnly();if(limited(ip,20))throw Object.assign(new Error('Too many attempts'),{code:429});
      const name=str(b.name,60),email=str(b.email,100).toLowerCase(),role=str(b.role,20);
      if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!['chef','reception'].includes(role))throw new Error('Enter a name, valid email and choose Chef or Reception');
      if(db.staff.some(s=>s.email===email&&s.active!==false))throw new Error('This email already has an active staff account');
      db.staffInvites=db.staffInvites.filter(i=>!(i.rid===r.id&&i.email===email&&i.usedAt===null));
      const token=crypto.randomBytes(32).toString('hex'),invite={id:id(),rid:r.id,name,email,role,tokenHash:crypto.createHash('sha256').update(token).digest('hex'),created:Date.now(),expires:Date.now()+72*3600e3,usedAt:null};
      db.staffInvites.push(invite);save();
      const base=(process.env.APP_URL||'https://el-restaurant-os.onrender.com').replace(/\/$/,'');
      return out(res,200,{ok:true,link:base+'/join?token='+token,expires:invite.expires});
    }
    if(p==='/api/me/staff/update'&&req.method==='POST'){
      const r=ownerOnly(),s=db.staff.find(x=>x.id===str(b.id,40)&&x.rid===r.id);if(!s)throw Object.assign(new Error('Staff member not found'),{code:404});
      const name=str(b.name,60),role=str(b.role,60);if(!name||!role)throw new Error('Enter a name and position');
      s.name=name;s.role=role;save();return out(res,200,{ok:true});
    }
    if(p==='/api/me/staff/remove'&&req.method==='POST'){
      const r=ownerOnly(),s=db.staff.find(x=>x.id===str(b.id,40)&&x.rid===r.id);if(!s)throw Object.assign(new Error('Staff member not found'),{code:404});
      s.active=false;s.revokedAt=Date.now();save();return out(res,200,{ok:true});
    }
    if(p==='/api/me'&&req.method==='GET'){const r=auth(),sub=subscriptionState(r);return out(res,200,{r:{...pub(r),email:r.email,subscription:{countryCode:r.countryCode||'ZA',currencyCode:r.currencyCode||'ZAR',currencySymbol:r.currencySymbol||'R',monthlyPrice:r.monthlyPrice??SA_MONTHLY_PRICE,trialStartedAt:r.trialStartedAt||r.created,trialEndsAt:sub.trialEndsAt,subscriptionEndsAt:r.subscriptionEndsAt||null,endsAt:sub.endsAt,status:sub.status}}})}
    if(p==='/api/me'&&req.method==='PUT'){const r=auth();
      for(const k of['name','tagline','phone','address','offer','reviewUrl'])if(k in b)r[k]=str(b[k],k==='reviewUrl'?300:120);
      if(!r.name)throw new Error('Name required');
      for(const k of['accent','accent2','bg'])if(typeof b[k]==='string'&&/^#[0-9a-fA-F]{6}$/.test(b[k]))r[k]=b[k];
      if('hours' in b)r.hours=str(b.hours,200);
      if('currency' in b)r.currency=str(b.currency,4)||'$';
      if('validDays' in b)r.validDays=Math.min(90,Math.max(1,parseInt(b.validDays)||14));
      if('ordersOpen' in b)r.ordersOpen=!!b.ordersOpen;
      if('referralReward' in b&&b.referralReward&&typeof b.referralReward==='object'){const type=b.referralReward.type==='percent'?'percent':'fixed',value=Number(b.referralReward.value);if(Number.isFinite(value)&&value>=0&&value<=(type==='percent'?100:100000))r.referralReward={type,value:Math.round(value*100)/100};}
      if('logo' in b)r.logo=String(b.logo||'').startsWith('data:image/')&&b.logo.length<900000?b.logo:'';
      if('menu' in b)r.menu=cleanMenu(b.menu);
      save();return out(res,200,{r:{...pub(r),email:r.email}});}
    if(p==='/api/me/email'&&req.method==='POST'){const r=auth();if(limited(ip,10))throw Object.assign(new Error('Too many attempts'),{code:429});
      if(!checkPw(String(b.password||''),r.pw))throw new Error('Current password is wrong');const e=str(b.email).toLowerCase();
      if(!/^\S+@\S+\.\S+$/.test(e))throw new Error('Enter a valid email');if(Object.values(db.restaurants).some(x=>x.email===e&&x.id!==r.id))throw new Error('Email already in use');
      r.email=e;save();return out(res,200,{ok:true})}
    if(p==='/api/me/password'&&req.method==='POST'){const r=auth();if(limited(ip,10))throw Object.assign(new Error('Too many attempts'),{code:429});
      if(!checkPw(String(b.current||''),r.pw))throw new Error('Current password is wrong');if(String(b.next||'').length<6)throw new Error('New password must be 6+ characters');
      r.pw=hashPw(String(b.next));save();return out(res,200,{ok:true})}
    if(p==='/api/me/delete'&&req.method==='POST'){const r=auth();if(!checkPw(String(b.password||''),r.pw))throw new Error('Password is wrong');
      delete db.restaurants[r.id];for(const k of['customers','orders','reviews','expenses'])db[k]=db[k].filter(x=>x.rid!==r.id);save();return out(res,200,{ok:true})}
    if(p==='/api/me/finance'&&req.method==='GET'){
      const r=ownerOnly(),expenses=db.expenses.filter(x=>x.rid===r.id).slice().sort((a,b)=>(b.created||0)-(a.created||0));
      const completed=db.orders.filter(o=>o.rid===r.id&&o.status==='done');
      const income=completed.reduce((sum,o)=>sum+(Number(o.total)||0),0);
      return out(res,200,{expenses,income:Number(income.toFixed(2)),completedOrders:completed.length});
    }
    if(p==='/api/me/expense'&&req.method==='POST'){
      const r=ownerOnly(),categories=['Stock & ingredients','Staff wages','Rent','Electricity & water','Transport','Equipment & repairs','Marketing','Other'];
      const category=str(b.category,60),description=str(b.description,160),paidTo=str(b.paidTo,100),amount=Number(b.amount),date=str(b.date,10);
      if(!categories.includes(category))throw new Error('Choose a valid expense category');
      if(!description)throw new Error('Describe what the money was used for');
      if(!Number.isFinite(amount)||amount<=0||amount>100000000)throw new Error('Enter a valid amount');
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(Date.parse(date+'T12:00:00')))throw new Error('Choose a valid expense date');
      const expense={id:id(),rid:r.id,category,description,paidTo,amount:Number(amount.toFixed(2)),date,created:Date.now()};
      db.expenses.push(expense);save();return out(res,200,{ok:true,expense});
    }
    if(p==='/api/me/expense/delete'&&req.method==='POST'){
      const r=ownerOnly(),index=db.expenses.findIndex(x=>x.id===str(b.id,40)&&x.rid===r.id);
      if(index<0)throw Object.assign(new Error('Expense record not found'),{code:404});
      db.expenses.splice(index,1);save();return out(res,200,{ok:true});
    }
    if(p==='/api/me/data'){const r=auth();return out(res,200,{customers:db.customers.filter(c=>c.rid===r.id).reverse(),orders:db.orders.filter(o=>o.rid===r.id).reverse().slice(0,200),reviews:db.reviews.filter(x=>x.rid===r.id).reverse()})}
    if(p==='/api/me/redeem'&&req.method==='POST'){const r=auth();const c=db.customers.find(c=>c.rid===r.id&&c.code===str(b.code).toUpperCase());
      if(!c)throw new Error('Code not found');if(c.redeemed)throw new Error('Already redeemed');if(c.expires<Date.now())throw new Error('Code expired');
      c.redeemed=true;save();return out(res,200,{ok:true,name:c.name,offer:r.offer})}
    if(p==='/api/me/order'&&req.method==='POST'){const r=auth();const o=db.orders.find(o=>o.id===b.id&&o.rid===r.id);if(!o)throw new Error('Not found');const previous=o.status;o.status=['new','preparing','done'].includes(b.status)?b.status:o.status;if(o.status==='done'&&previous!=='done'&&o.appliedReferralReward&&o.code){const buyer=db.customers.find(c=>c.rid===r.id&&c.code===o.code),used=buyer?.referralRewards?.find(x=>x.reservedOrderId===o.id);if(used){used.redeemedAt=Date.now();used.redeemedOrderId=o.id;}}
      if(o.status==='done'&&previous!=='done'&&o.referralReferrerId&&!o.referralRewardIssued){const referrer=db.customers.find(c=>c.id===o.referralReferrerId&&c.rid===r.id);if(referrer&&o.referralRewardSnapshot&&Number(o.referralRewardSnapshot.value)>0){if(!Array.isArray(referrer.referralRewards))referrer.referralRewards=[];referrer.referralRewards.push({id:id(),type:o.referralRewardSnapshot.type,value:o.referralRewardSnapshot.value,friendName:o.customer,orderId:o.id,createdAt:Date.now(),redeemedAt:null});o.referralRewardIssued=true;}}save();return out(res,200,{ok:true,referralRewardIssued:!!o.referralRewardIssued})}
    if((m=p.match(/^\/api\/r\/([\w-]+)(?:\/(\w+))?$/))){
      const r=Object.values(db.restaurants).find(r=>r.slug===m[1]);if(!r)throw Object.assign(new Error('Restaurant not found'),{code:404});
      if(r.deactivatedAt)throw Object.assign(new Error('This restaurant is currently unavailable.'),{code:404});
      const act=m[2];
      if(!act&&req.method==='GET')return out(res,200,pub(r));
      if(act==='claim'){
        if(limited(ip,15))throw Object.assign(new Error('Too many attempts'),{code:429});
        const name=str(b.name,60),phone=str(b.phone,25).replace(/[^\d+]/g,''),email=str(b.email,100);
        if(!name||phone.replace(/\D/g,'').length<7)throw new Error('Enter your name and a valid phone number');
        let c=db.customers.find(c=>c.rid===r.id&&c.phone===phone);
        if(!c){let code;do code=(name[0]+(name.split(' ')[1]||name)[0]).toUpperCase().replace(/[^A-Z]/g,'X')+'-'+crypto.randomBytes(3).toString('hex').slice(0,4).toUpperCase();while(db.customers.some(x=>x.code===code));
          c={id:id(),rid:r.id,name,phone,email,birthday:str(b.birthday,20),code,points:0,redeemed:false,created:Date.now(),expires:Date.now()+(r.validDays||14)*864e5};db.customers.push(c);save()}
        return out(res,200,{code:c.code,name:c.name,expires:c.expires,redeemed:c.redeemed,points:c.points});
      }
      if(act==='chat'){if(limited(ip,30))throw Object.assign(new Error('Slow down a little'),{code:429});return out(res,200,await chat(r,b.messages))}
      if(act==='order'){
        if(r.ordersOpen===false)throw new Error('Sorry, we are not taking orders right now');
        const c=db.customers.find(c=>c.rid===r.id&&c.code===str(b.code).toUpperCase());
        const referralCode=str(b.referralCode,30).toUpperCase(),referrer=referralCode?db.customers.find(x=>x.rid===r.id&&x.code===referralCode):null;
        const items=(Array.isArray(b.items)?b.items:[]).map(i=>{const mi=r.menu.find(x=>x.name===i.name);return mi&&{name:mi.name,price:mi.price,qty:Math.min(20,Math.max(1,parseInt(i.qty)||1))}}).filter(Boolean);
        if(!items.length)throw new Error('Cart is empty');
        const guestPhone=str(b.phone,25).replace(/[^\d+]/g,'');if(guestPhone&&guestPhone.replace(/\D/g,'').length<7)throw new Error('Enter a valid phone number for order updates');
        const buyerPhone=c?c.phone:guestPhone,phoneDigits=String(buyerPhone||'').replace(/\D/g,'');
        if(referralCode){if(!referrer)throw new Error('That referral code is not valid');if(!buyerPhone||phoneDigits.length<7)throw new Error('Enter a valid phone number to use a referral code');if(referrer.id===(c&&c.id)||String(referrer.phone||'').replace(/\D/g,'')===phoneDigits)throw new Error('You cannot use your own referral code');if(db.orders.some(x=>x.rid===r.id&&String(x.phone||'').replace(/\D/g,'')===phoneDigits))throw new Error('Referral rewards are only available on a friend’s first order');if(!r.referralReward||Number(r.referralReward.value)<=0)throw new Error('This restaurant has not enabled referral rewards');}
        const itemsTotal=+items.reduce((sum,i)=>sum+i.price*i.qty,0).toFixed(2),orderId=id();
        let appliedReferralReward=null,discount=0;
        if(c&&Array.isArray(c.referralRewards)){const reward=c.referralRewards.find(x=>!x.redeemedAt&&!x.reservedOrderId&&Number(x.value)>0);if(reward){discount=reward.type==='percent'?+(itemsTotal*Math.min(100,Number(reward.value))/100).toFixed(2):Math.min(itemsTotal,Number(reward.value));discount=+Math.max(0,discount).toFixed(2);if(discount>0){reward.reservedOrderId=orderId;appliedReferralReward={type:reward.type,value:reward.value,discount};}}}
        const receiptToken=crypto.randomBytes(32).toString('hex');
        const o={id:orderId,rid:r.id,customer:c?c.name:'Guest',phone:buyerPhone||'',code:c?c.code:'',table:str(b.table,20),note:str(b.note,200),items,subtotal:itemsTotal,discount,total:+(itemsTotal-discount).toFixed(2),appliedReferralReward,status:'new',created:Date.now(),receiptTokenHash:crypto.createHash('sha256').update(receiptToken).digest('hex'),customerConfirmedAt:null,referralReferrerId:referralCode?referrer.id:null,referralCode:referralCode||'',referralRewardSnapshot:referralCode?{type:r.referralReward.type==='percent'?'percent':'fixed',value:Number(r.referralReward.value)}:null,referralRewardIssued:false};
        db.orders.push(o);if(c)c.points+=50;save();return out(res,200,{ok:true,id:o.id,receiptToken,total:o.total,subtotal:o.subtotal,discount:o.discount,appliedReferralReward,points:c?c.points:0});
      }
      if(act==='track'&&req.method==='GET'){
        const order=db.orders.find(x=>x.id===str(u.searchParams.get('order'),40)&&x.rid===r.id);
        const token=str(u.searchParams.get('token'),100),hash=crypto.createHash('sha256').update(token).digest('hex');
        if(!order||!order.receiptTokenHash||order.receiptTokenHash!==hash)throw Object.assign(new Error('Order tracking link is invalid'),{code:404});
        return out(res,200,{status:order.status,confirmed:!!order.customerConfirmedAt,confirmedAt:order.customerConfirmedAt||null,created:order.created});
      }
      if(act==='confirm'&&req.method==='POST'){
        const order=db.orders.find(x=>x.id===str(b.orderId,40)&&x.rid===r.id);
        const token=str(b.token,100),hash=crypto.createHash('sha256').update(token).digest('hex');
        if(!order||!order.receiptTokenHash||order.receiptTokenHash!==hash)throw Object.assign(new Error('Order confirmation link is invalid'),{code:404});
        if(order.customerConfirmedAt)return out(res,200,{ok:true,alreadyConfirmed:true});
        if(order.status!=='done')throw Object.assign(new Error('The restaurant has not marked this order ready yet'),{code:409});
        order.customerConfirmedAt=Date.now();save();return out(res,200,{ok:true,confirmedAt:order.customerConfirmedAt});
      }
      if(act==='review'&&req.method==='POST'){
        const order=db.orders.find(x=>x.id===str(b.orderId,40)&&x.rid===r.id);
        const token=str(b.token,100),hash=crypto.createHash('sha256').update(token).digest('hex');
        if(!order||!order.receiptTokenHash||order.receiptTokenHash!==hash)throw Object.assign(new Error('Review link is invalid'),{code:404});
        if(!order.customerConfirmedAt)throw Object.assign(new Error('Please confirm that you received your food first'),{code:403});
        if(db.reviews.some(x=>x.orderId===order.id))throw Object.assign(new Error('A review has already been submitted for this order'),{code:409});
        db.reviews.push({id:id(),rid:r.id,orderId:order.id,customer:order.customer,rating:Math.min(5,Math.max(1,parseInt(b.rating)||5)),text:str(b.text,500),created:Date.now()});save();return out(res,200,{ok:true})}
    }
    out(res,404,{error:'Not found'});
  }catch(e){out(res,e.code>=400?e.code:400,{error:e.message})}
});
init().then(()=>server.listen(PORT,()=>console.log('EL Restaurant OS on :'+PORT+(SB?' [Supabase storage]':' [local file storage]')+(KEY?'':'  (set GROQ_API_KEY to enable AI chat)')))).catch(e=>{console.error(e.message);process.exit(1)});
},permissions,orders,finance,menu:permissions.manageMenu?(a.r.menu||[]):null,stock:permissions.manageStock?db.inventory.filter(x=>x.rid===a.r.id):null});
    }
    if(p==='/api/workspace/expense'&&req.method==='POST'){
      const a=actor();if(!orgCan(a,'manageFinance'))throw Object.assign(new Error('You do not have permission to record expenses'),{code:403});
      const categories=['Stock & ingredients','Staff wages','Rent','Electricity & water','Transport','Equipment & repairs','Marketing','Other'];
      const category=str(b.category,60),description=str(b.description,160),paidTo=str(b.paidTo,100),amount=Number(b.amount),date=str(b.date,10);
      if(!categories.includes(category)||!description||!Number.isFinite(amount)||amount<=0||amount>100000000||!/^\\d{4}-\\d{2}-\\d{2}$/.test(date))throw new Error('Enter a valid expense');
      const expense={id:id(),rid:a.r.id,category,description,paidTo,amount:Number(amount.toFixed(2)),date,created:Date.now(),recordedBy:a.staff.name};
      db.expenses.push(expense);save();return out(res,200,{ok:true,expense});
    }
    if(p==='/api/workspace/menu'&&req.method==='POST'){
      const a=actor();if(!orgCan(a,'manageMenu'))throw Object.assign(new Error('You do not have permission to manage the menu'),{code:403});
      if(!Array.isArray(b.menu))throw new Error('Menu must be a list');a.r.menu=cleanMenu(b.menu);save();return out(res,200,{ok:true,menu:a.r.menu});
    }
    if(p==='/api/workspace/stock'&&req.method==='POST'){
      const a=actor();if(!orgCan(a,'manageStock'))throw Object.assign(new Error('You do not have permission to manage stock'),{code:403});
      const name=str(b.name,100),unit=str(b.unit,24)||'units',quantity=Number(b.quantity),minimum=Number(b.minimum)||0;
      if(!name||!Number.isFinite(quantity)||quantity<0||!Number.isFinite(minimum)||minimum<0)throw new Error('Enter a valid stock item and quantity');
      if(b.id){const item=db.inventory.find(x=>x.id===str(b.id,40)&&x.rid===a.r.id);if(!item)throw Object.assign(new Error('Stock item not found'),{code:404});item.name=name;item.unit=unit;item.quantity=quantity;item.minimum=minimum;item.updated=Date.now();save();return out(res,200,{item})}
      const item={id:id(),rid:a.r.id,name,unit,quantity,minimum,created:Date.now()};db.inventory.push(item);save();return out(res,200,{item});
    }
    if(p==='/api/workspace/stock/delete'&&req.method==='POST'){
      const a=actor();if(!orgCan(a,'manageStock'))throw Object.assign(new Error('You do not have permission to manage stock'),{code:403});
      const i=db.inventory.findIndex(x=>x.id===str(b.id,40)&&x.rid===a.r.id);if(i<0)throw Object.assign(new Error('Stock item not found'),{code:404});db.inventory.splice(i,1);save();return out(res,200,{ok:true});
    }
    if(p==='/api/founder/login'&&req.method==='POST'){
      if(limited(ip,5))throw Object.assign(new Error('Too many attempts. Please wait a minute.'),{code:429});
      const configured=process.env.FOUNDER_PASSWORD;
      if(!configured)throw Object.assign(new Error('Founder access is not configured on the server'),{code:503});
      const supplied=String(b.pin||''),a=Buffer.from(supplied),z=Buffer.from(configured);
      if(!supplied||a.length!==z.length||!crypto.timingSafeEqual(a,z))throw Object.assign(new Error('Incorrect founder PIN'),{code:401});
      return out(res,200,{token:sign({role:'founder',exp:Date.now()+12*3600e3})});
    }
    if(p==='/api/founder/overview'&&req.method==='GET'){
      const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');
      const founder=verify(token);
      if(!founder||founder.role!=='founder')throw Object.assign(new Error('Founder sign-in required'),{code:401});
      const now=Date.now(),restaurants=Object.values(db.restaurants).map(r=>{
        const status=String(r.subscriptionStatus||'trial').toLowerCase();
        const deactivated=!!r.deactivatedAt;
        const trialEndsAt=Number(r.trialEndsAt||((r.created||now)+30*864e5));
        const sub=subscriptionState(r),paid=sub.status==='active';
        const inTrial=sub.status==='trial';
        return {id:r.id,name:r.name||'Unnamed restaurant',slug:r.slug||'',email:r.email||'',countryCode:r.countryCode||'',created:r.created||null,subscriptionStatus:deactivated?'deactivated':paid?'active':inTrial?'trial':'expired/inactive',deactivated,trialEndsAt,subscriptionEndsAt:r.subscriptionEndsAt||null,monthlyPrice:r.monthlyPrice??null,currencyCode:r.currencyCode||''};
      }).sort((a,b)=>(b.created||0)-(a.created||0));
      const payments=(Array.isArray(db.payments)?db.payments:[]).slice().sort((a,b)=>(b.receivedAt||0)-(a.receivedAt||0));
      const revenue={};payments.forEach(p=>{const c=p.currencyCode||'UNKNOWN';revenue[c]=(revenue[c]||0)+Number(p.amount||0)});
      return out(res,200,{stats:{total:restaurants.length,active:restaurants.filter(r=>r.subscriptionStatus==='active').length,trials:restaurants.filter(r=>r.subscriptionStatus==='trial').length,expired:restaurants.filter(r=>r.subscriptionStatus==='expired/inactive').length,deactivated:restaurants.filter(r=>r.deactivated).length},restaurants,payments,revenue});
    }
    if(p==='/api/founder/payment'&&req.method==='POST'){
      const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');
      const founder=verify(token);
      if(!founder||founder.role!=='founder')throw Object.assign(new Error('Founder sign-in required'),{code:401});
      const restaurantId=str(b.restaurantId,40),r=db.restaurants[restaurantId];
      if(!r)throw Object.assign(new Error('Choose a valid restaurant'),{code:404});
      const amount=Number(b.amount),reference=str(b.reference,100),note=str(b.note,240);
      if(!Number.isFinite(amount)||amount<=0||amount>100000000)throw new Error('Enter a valid payment amount');
      if(!reference)throw new Error('Enter the payment reference');
      if(db.payments.some(x=>String(x.reference||'').toLowerCase()===reference.toLowerCase()))throw Object.assign(new Error('That payment reference has already been recorded'),{code:409});
      const currencyCode=r.currencyCode||'USD',expected=Number(r.monthlyPrice??(r.countryCode==='ZA'?SA_MONTHLY_PRICE:INTL_MONTHLY_PRICE));
      const symbol=r.currencySymbol||(currencyCode==='ZAR'?"R":"$");
      if(Math.abs(amount-expected)>0.01)throw Object.assign(new Error("The recorded amount must match this restaurant's monthly subscription price ("+symbol+expected.toFixed(2)+")."),{code:400});
      const payment={id:id(),restaurantId:r.id,restaurantName:r.name||'Unnamed restaurant',email:r.email||'',amount:Number(amount.toFixed(2)),currencyCode,reference,note,receivedAt:Date.now()};
      const now=Date.now(),currentEnd=Number(r.subscriptionEndsAt||0);r.subscriptionStatus='active';r.subscriptionStartedAt=now;r.subscriptionEndsAt=Math.max(now,currentEnd)+30*864e5;
      db.payments.push(payment);save();return out(res,200,{ok:true,payment,subscriptionStatus:r.subscriptionStatus,subscriptionEndsAt:r.subscriptionEndsAt});
    }
    if(p==='/api/founder/restaurant-status'&&req.method==='POST'){
      const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');
      const founder=verify(token);
      if(!founder||founder.role!=='founder')throw Object.assign(new Error('Founder sign-in required'),{code:401});
      const restaurantId=str(b.restaurantId,40),r=db.restaurants[restaurantId];
      if(!r)throw Object.assign(new Error('Restaurant not found'),{code:404});
      if(!['deactivate','activate'].includes(b.action))throw new Error('Choose deactivate or activate');
      if(b.action==='deactivate'){r.deactivatedAt=r.deactivatedAt||Date.now();r.deactivatedBy='founder';}
      else {delete r.deactivatedAt;delete r.deactivatedBy;}
      save();return out(res,200,{ok:true,deactivated:!!r.deactivatedAt});
    }
    let m;
    if(p==='/api/signup'&&req.method==='POST'){
      if(limited(ip,10))throw Object.assign(new Error('Too many attempts'),{code:429});
      const email=str(b.email).toLowerCase(),name=str(b.name,60),pw=String(b.password||''),pin=String(b.recoveryPin||''),country=str(b.country,2).toUpperCase();
      if(!/^\S+@\S+\.\S+$/.test(email)||!name||pw.length<8||!/^\d{8}$/.test(pin))throw new Error('Enter restaurant name, valid email, a password of 8+ characters and an 8-digit recovery PIN');
      if(!VALID_COUNTRY_CODES.has(country))throw new Error('Please choose a valid country before creating your restaurant account');
      if(Object.values(db.restaurants).some(r=>r.email===email))throw new Error('Email already registered');
      let slug=slugify(name);while(Object.values(db.restaurants).some(r=>r.slug===slug))slug+='-'+id().slice(0,3);
      const trialStartedAt=Date.now(),isSouthAfrica=country==='ZA';
      const r={id:id(),slug,email,pw:hashPw(pw),recoveryPinHash:hashPw(pin),name,tagline:'',phone:'',address:'',logo:'',offer:'Free Appetizer',reviewUrl:'',menu:[],countryCode:country,currencyCode:isSouthAfrica?'ZAR':'USD',currencySymbol:isSouthAfrica?'R':'$',monthlyPrice:isSouthAfrica?SA_MONTHLY_PRICE:INTL_MONTHLY_PRICE,trialStartedAt,trialEndsAt:trialStartedAt+30*864e5,subscriptionStatus:'trial',created:trialStartedAt};
      db.restaurants[r.id]=r;
      const dev=recordDevice(r,b.deviceId),info=deviceDetails(req);
      save();
      await discordAlert('🆕 **New restaurant registered**\nRestaurant: '+r.name+'\nDevice: '+info.device+'\nBrowser: '+info.browser+'\nRepeated device across accounts: '+(dev.repeat?'⚠️ YES':'No')+'\nAccounts seen on this browser: '+dev.count);
      return out(res,200,{token:sign({id:r.id,exp:Date.now()+30*864e5})});
    }
    if(p==='/api/login'&&req.method==='POST'){
      if(limited(ip,10))throw Object.assign(new Error('Too many attempts'),{code:429});
      const r=Object.values(db.restaurants).find(r=>r.email===str(b.email).toLowerCase());
      if(!r||!checkPw(String(b.password||''),r.pw))throw new Error('Wrong email or password');
      if(r.deactivatedAt)throw Object.assign(new Error('This restaurant account has been deactivated. Contact ELHAM support.'),{code:403});
      const dev=recordDevice(r,b.deviceId),info=deviceDetails(req);
      save();
      await discordAlert('🔐 **Restaurant login**\nRestaurant: '+r.name+'\nDevice: '+info.device+'\nBrowser: '+info.browser+'\nRepeated device across accounts: '+(dev.repeat?'⚠️ YES':'No')+'\nAccounts seen on this browser: '+dev.count+'\nTime: '+new Date().toLocaleString('en-ZA',{timeZone:'Africa/Johannesburg'}));
      return out(res,200,{token:sign({id:r.id,exp:Date.now()+30*864e5})});
    }

    if(p==='/api/me/recovery-pin'&&req.method==='POST'){
      const r=ownerOnly(),current=String(b.currentPassword||''),pin=String(b.pin||''),confirm=String(b.confirmPin||'');
      if(!checkPw(current,r.pw))throw Object.assign(new Error('Your current password is incorrect.'),{code:401});
      if(!/^\d{8}$/.test(pin))throw new Error('Your recovery PIN must contain exactly 8 digits.');
      if(pin!==confirm)throw new Error('The recovery PINs do not match.');
      r.recoveryPinHash=hashPw(pin);save();return out(res,200,{ok:true,message:'Recovery PIN saved securely.'});
    }
    if(p==='/api/password/reset'&&req.method==='POST'){
      if(limited(ip,8))throw Object.assign(new Error('Too many attempts. Please wait a minute and try again.'),{code:429});
      const email=str(b.email,100).toLowerCase(),pin=String(b.pin||''),pw=String(b.password||''),confirm=String(b.confirmPassword||'');
      if(!/^\\S+@\\S+\\.\\S+$/.test(email)||!/^\\d{8}$/.test(pin))throw Object.assign(new Error('Enter your registered email and 8-digit recovery PIN.'),{code:400});
      if(pw.length<8)throw new Error('Your new password must be at least 8 characters.');
      if(pw!==confirm)throw new Error('The passwords do not match.');
      const r=Object.values(db.restaurants).find(x=>x.email===email);
      if(!r||r.deactivatedAt||!r.recoveryPinHash||!checkPw(pin,r.recoveryPinHash))throw Object.assign(new Error('The email or recovery PIN is incorrect, or a recovery PIN has not been set.'),{code:400});
      r.pw=hashPw(pw);db.passwordResets=db.passwordResets.filter(x=>x.rid!==r.id);save();
      return out(res,200,{ok:true});
    }
    if(p==='/api/staff/invite'&&req.method==='GET'){
      const token=str(u.searchParams.get('token'),120),hash=crypto.createHash('sha256').update(token).digest('hex');
      const inv=db.staffInvites.find(x=>x.tokenHash===hash&&x.usedAt===null&&x.expires>Date.now());
      const r=inv&&db.restaurants[inv.rid];if(!inv||!r)throw Object.assign(new Error('This invitation is invalid, expired or already used'),{code:410});
      if(r.deactivatedAt)throw Object.assign(new Error('This restaurant account is deactivated. New staff cannot join.'),{code:403});
      return out(res,200,{name:inv.name,email:inv.email,role:inv.role,restaurant:r.name,owner:r.name,expires:inv.expires});
    }
    if(p==='/api/staff/accept'&&req.method==='POST'){
      if(limited(ip,8))throw Object.assign(new Error('Too many attempts'),{code:429});
      const token=str(b.token,120),pw=String(b.password||''),hash=crypto.createHash('sha256').update(token).digest('hex');
      const inv=db.staffInvites.find(x=>x.tokenHash===hash&&x.usedAt===null&&x.expires>Date.now());
      const r=inv&&db.restaurants[inv.rid];if(!inv||!r)throw Object.assign(new Error('This invitation is invalid, expired or already used'),{code:410});
      if(pw.length<8)throw new Error('Password must be at least 8 characters');
      if(db.staff.some(s=>s.email===inv.email&&s.active!==false))throw new Error('An active staff account already uses this email');
      const s={id:id(),rid:r.id,name:inv.name,email:inv.email,role:inv.role,positionId:inv.positionId||'',departmentId:inv.departmentId||'',managerId:inv.managerId||'',permissions:inv.permissions||{},pw:hashPw(pw),active:true,created:Date.now()};
      db.staff.push(s);inv.usedAt=Date.now();save();
      return out(res,200,{token:sign({staff:true,id:s.id,rid:r.id,exp:Date.now()+30*864e5})});
    }
    if(p==='/api/team/login'&&req.method==='POST'){
      if(limited(ip,10))throw Object.assign(new Error('Too many attempts'),{code:429});
      const email=str(b.email,100).toLowerCase(),s=db.staff.find(x=>x.email===email&&x.active!==false);
      if(!s||!checkPw(String(b.password||''),s.pw))throw new Error('Wrong email or password');
      if(db.restaurants[s.rid]?.deactivatedAt)throw Object.assign(new Error('This restaurant account has been deactivated. Contact ELHAM support.'),{code:403});
      return out(res,200,{token:sign({staff:true,id:s.id,rid:s.rid,exp:Date.now()+30*864e5})});
    }
    if(p==='/api/team/me'&&req.method==='GET'){
      const a=actor();if(a.role==='owner')throw Object.assign(new Error('This is a staff-only page'),{code:403});
      return out(res,200,{staff:{id:a.staff.id,name:a.staff.name,email:a.staff.email,role:a.role,positionId:a.staff.positionId||'',departmentId:a.staff.departmentId||'',permissions:db.positions.find(p=>p.id===a.staff.positionId&&p.rid===a.r.id)?.permissions||a.staff.permissions||{}},restaurant:{name:a.r.name,logo:a.r.logo,currency:a.r.currency||'$'}});
    }
    if(p==='/api/team/data'&&req.method==='GET'){
      const a=actor();if(a.role==='owner')throw Object.assign(new Error('This is a staff-only page'),{code:403});
      if(!orgCan(a,'manageOrders')&&!orgCan(a,'manageKitchen')&&a.role!=='chef'&&a.role!=='reception')throw Object.assign(new Error('Your position does not have order access'),{code:403});
      const orders=db.orders.filter(o=>o.rid===a.r.id).reverse().slice(0,150).map(o=>({id:o.id,customer:a.role==='reception'?o.customer:'',phone:a.role==='reception'?o.phone:'',table:o.table,note:o.note,items:o.items,status:o.status,preparedBy:o.preparedBy||'',preparedAt:o.preparedAt||null,created:o.created}));
      return out(res,200,{orders});
    }
    if(p==='/api/team/item'&&req.method==='POST'){
      const a=actor();if(a.role!=='chef'&&!orgCan(a,'manageKitchen'))throw Object.assign(new Error('Your position does not have kitchen preparation access'),{code:403});
      const o=db.orders.find(x=>x.id===b.id&&x.rid===a.r.id);if(!o)throw Object.assign(new Error('Order not found'),{code:404});
      const index=Number(b.itemIndex);if(!Number.isInteger(index)||index<0||index>=o.items.length)throw new Error('Dish not found');
      const item=o.items[index];item.preparedBy=a.staff.name;item.preparedById=a.staff.id;item.preparedAt=Date.now();save();return out(res,200,{ok:true});
    }
    if(p==='/api/team/order'&&req.method==='POST'){
      const a=actor();if(a.role!=='chef'&&!orgCan(a,'manageKitchen'))throw Object.assign(new Error('Your position does not have kitchen order access'),{code:403});
      const o=db.orders.find(x=>x.id===b.id&&x.rid===a.r.id);if(!o)throw Object.assign(new Error('Order not found'),{code:404});
      if(!['new','preparing','done'].includes(b.status))throw new Error('Invalid order status');
      o.status=b.status;o.updated=Date.now();o.updatedBy=a.staff.name;if(b.status==='done'){o.preparedBy=a.staff.name;o.preparedById=a.staff.id;o.preparedAt=Date.now();}save();return out(res,200,{ok:true});
    }
    if(p==='/api/me/staff'&&req.method==='GET'){
      const r=ownerOnly();
      return out(res,200,{staff:db.staff.filter(s=>s.rid===r.id).map(s=>({id:s.id,name:s.name,email:s.email,role:s.role,positionId:s.positionId||'',departmentId:s.departmentId||'',managerId:s.managerId||'',permissions:s.permissions||{},active:s.active!==false,created:s.created})),invites:db.staffInvites.filter(i=>i.rid===r.id&&i.usedAt===null&&i.expires>Date.now()).map(i=>({id:i.id,name:i.name,email:i.email,role:i.role,positionId:i.positionId||'',departmentId:i.departmentId||'',managerId:i.managerId||'',expires:i.expires}))});
    }
    if(p==='/api/me/staff/invite'&&req.method==='POST'){
      const r=ownerOnly();if(limited(ip,20))throw Object.assign(new Error('Too many attempts'),{code:429});
      const name=str(b.name,60),email=str(b.email,100).toLowerCase(),role=str(b.role,20);
      if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!['chef','reception'].includes(role))throw new Error('Enter a name, valid email and choose Chef or Reception');
      if(db.staff.some(s=>s.email===email&&s.active!==false))throw new Error('This email already has an active staff account');
      db.staffInvites=db.staffInvites.filter(i=>!(i.rid===r.id&&i.email===email&&i.usedAt===null));
      const token=crypto.randomBytes(32).toString('hex'),invite={id:id(),rid:r.id,name,email,role,tokenHash:crypto.createHash('sha256').update(token).digest('hex'),created:Date.now(),expires:Date.now()+72*3600e3,usedAt:null};
      db.staffInvites.push(invite);save();
      const base=(process.env.APP_URL||'https://el-restaurant-os.onrender.com').replace(/\/$/,'');
      return out(res,200,{ok:true,link:base+'/join?token='+token,expires:invite.expires});
    }
    if(p==='/api/me/staff/update'&&req.method==='POST'){
      const r=ownerOnly(),s=db.staff.find(x=>x.id===str(b.id,40)&&x.rid===r.id);if(!s)throw Object.assign(new Error('Staff member not found'),{code:404});
      const name=str(b.name,60),role=str(b.role,60);if(!name||!role)throw new Error('Enter a name and position');
      s.name=name;s.role=role;save();return out(res,200,{ok:true});
    }
    if(p==='/api/me/staff/remove'&&req.method==='POST'){
      const r=ownerOnly(),s=db.staff.find(x=>x.id===str(b.id,40)&&x.rid===r.id);if(!s)throw Object.assign(new Error('Staff member not found'),{code:404});
      s.active=false;s.revokedAt=Date.now();save();return out(res,200,{ok:true});
    }
    if(p==='/api/me'&&req.method==='GET'){const r=auth(),sub=subscriptionState(r);return out(res,200,{r:{...pub(r),email:r.email,subscription:{countryCode:r.countryCode||'ZA',currencyCode:r.currencyCode||'ZAR',currencySymbol:r.currencySymbol||'R',monthlyPrice:r.monthlyPrice??SA_MONTHLY_PRICE,trialStartedAt:r.trialStartedAt||r.created,trialEndsAt:sub.trialEndsAt,subscriptionEndsAt:r.subscriptionEndsAt||null,endsAt:sub.endsAt,status:sub.status}}})}
    if(p==='/api/me'&&req.method==='PUT'){const r=auth();
      for(const k of['name','tagline','phone','address','offer','reviewUrl'])if(k in b)r[k]=str(b[k],k==='reviewUrl'?300:120);
      if(!r.name)throw new Error('Name required');
      for(const k of['accent','accent2','bg'])if(typeof b[k]==='string'&&/^#[0-9a-fA-F]{6}$/.test(b[k]))r[k]=b[k];
      if('hours' in b)r.hours=str(b.hours,200);
      if('currency' in b)r.currency=str(b.currency,4)||'$';
      if('validDays' in b)r.validDays=Math.min(90,Math.max(1,parseInt(b.validDays)||14));
      if('ordersOpen' in b)r.ordersOpen=!!b.ordersOpen;
      if('referralReward' in b&&b.referralReward&&typeof b.referralReward==='object'){const type=b.referralReward.type==='percent'?'percent':'fixed',value=Number(b.referralReward.value);if(Number.isFinite(value)&&value>=0&&value<=(type==='percent'?100:100000))r.referralReward={type,value:Math.round(value*100)/100};}
      if('logo' in b)r.logo=String(b.logo||'').startsWith('data:image/')&&b.logo.length<900000?b.logo:'';
      if('menu' in b)r.menu=cleanMenu(b.menu);
      save();return out(res,200,{r:{...pub(r),email:r.email}});}
    if(p==='/api/me/email'&&req.method==='POST'){const r=auth();if(limited(ip,10))throw Object.assign(new Error('Too many attempts'),{code:429});
      if(!checkPw(String(b.password||''),r.pw))throw new Error('Current password is wrong');const e=str(b.email).toLowerCase();
      if(!/^\S+@\S+\.\S+$/.test(e))throw new Error('Enter a valid email');if(Object.values(db.restaurants).some(x=>x.email===e&&x.id!==r.id))throw new Error('Email already in use');
      r.email=e;save();return out(res,200,{ok:true})}
    if(p==='/api/me/password'&&req.method==='POST'){const r=auth();if(limited(ip,10))throw Object.assign(new Error('Too many attempts'),{code:429});
      if(!checkPw(String(b.current||''),r.pw))throw new Error('Current password is wrong');if(String(b.next||'').length<6)throw new Error('New password must be 6+ characters');
      r.pw=hashPw(String(b.next));save();return out(res,200,{ok:true})}
    if(p==='/api/me/delete'&&req.method==='POST'){const r=auth();if(!checkPw(String(b.password||''),r.pw))throw new Error('Password is wrong');
      delete db.restaurants[r.id];for(const k of['customers','orders','reviews','expenses'])db[k]=db[k].filter(x=>x.rid!==r.id);save();return out(res,200,{ok:true})}
    if(p==='/api/me/finance'&&req.method==='GET'){
      const r=ownerOnly(),expenses=db.expenses.filter(x=>x.rid===r.id).slice().sort((a,b)=>(b.created||0)-(a.created||0));
      const completed=db.orders.filter(o=>o.rid===r.id&&o.status==='done');
      const income=completed.reduce((sum,o)=>sum+(Number(o.total)||0),0);
      return out(res,200,{expenses,income:Number(income.toFixed(2)),completedOrders:completed.length});
    }
    if(p==='/api/me/expense'&&req.method==='POST'){
      const r=ownerOnly(),categories=['Stock & ingredients','Staff wages','Rent','Electricity & water','Transport','Equipment & repairs','Marketing','Other'];
      const category=str(b.category,60),description=str(b.description,160),paidTo=str(b.paidTo,100),amount=Number(b.amount),date=str(b.date,10);
      if(!categories.includes(category))throw new Error('Choose a valid expense category');
      if(!description)throw new Error('Describe what the money was used for');
      if(!Number.isFinite(amount)||amount<=0||amount>100000000)throw new Error('Enter a valid amount');
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(Date.parse(date+'T12:00:00')))throw new Error('Choose a valid expense date');
      const expense={id:id(),rid:r.id,category,description,paidTo,amount:Number(amount.toFixed(2)),date,created:Date.now()};
      db.expenses.push(expense);save();return out(res,200,{ok:true,expense});
    }
    if(p==='/api/me/expense/delete'&&req.method==='POST'){
      const r=ownerOnly(),index=db.expenses.findIndex(x=>x.id===str(b.id,40)&&x.rid===r.id);
      if(index<0)throw Object.assign(new Error('Expense record not found'),{code:404});
      db.expenses.splice(index,1);save();return out(res,200,{ok:true});
    }
    if(p==='/api/me/data'){const r=auth();return out(res,200,{customers:db.customers.filter(c=>c.rid===r.id).reverse(),orders:db.orders.filter(o=>o.rid===r.id).reverse().slice(0,200),reviews:db.reviews.filter(x=>x.rid===r.id).reverse()})}
    if(p==='/api/me/redeem'&&req.method==='POST'){const r=auth();const c=db.customers.find(c=>c.rid===r.id&&c.code===str(b.code).toUpperCase());
      if(!c)throw new Error('Code not found');if(c.redeemed)throw new Error('Already redeemed');if(c.expires<Date.now())throw new Error('Code expired');
      c.redeemed=true;save();return out(res,200,{ok:true,name:c.name,offer:r.offer})}
    if(p==='/api/me/order'&&req.method==='POST'){const r=auth();const o=db.orders.find(o=>o.id===b.id&&o.rid===r.id);if(!o)throw new Error('Not found');const previous=o.status;o.status=['new','preparing','done'].includes(b.status)?b.status:o.status;if(o.status==='done'&&previous!=='done'&&o.appliedReferralReward&&o.code){const buyer=db.customers.find(c=>c.rid===r.id&&c.code===o.code),used=buyer?.referralRewards?.find(x=>x.reservedOrderId===o.id);if(used){used.redeemedAt=Date.now();used.redeemedOrderId=o.id;}}
      if(o.status==='done'&&previous!=='done'&&o.referralReferrerId&&!o.referralRewardIssued){const referrer=db.customers.find(c=>c.id===o.referralReferrerId&&c.rid===r.id);if(referrer&&o.referralRewardSnapshot&&Number(o.referralRewardSnapshot.value)>0){if(!Array.isArray(referrer.referralRewards))referrer.referralRewards=[];referrer.referralRewards.push({id:id(),type:o.referralRewardSnapshot.type,value:o.referralRewardSnapshot.value,friendName:o.customer,orderId:o.id,createdAt:Date.now(),redeemedAt:null});o.referralRewardIssued=true;}}save();return out(res,200,{ok:true,referralRewardIssued:!!o.referralRewardIssued})}
    if((m=p.match(/^\/api\/r\/([\w-]+)(?:\/(\w+))?$/))){
      const r=Object.values(db.restaurants).find(r=>r.slug===m[1]);if(!r)throw Object.assign(new Error('Restaurant not found'),{code:404});
      if(r.deactivatedAt)throw Object.assign(new Error('This restaurant is currently unavailable.'),{code:404});
      const act=m[2];
      if(!act&&req.method==='GET')return out(res,200,pub(r));
      if(act==='claim'){
        if(limited(ip,15))throw Object.assign(new Error('Too many attempts'),{code:429});
        const name=str(b.name,60),phone=str(b.phone,25).replace(/[^\d+]/g,''),email=str(b.email,100);
        if(!name||phone.replace(/\D/g,'').length<7)throw new Error('Enter your name and a valid phone number');
        let c=db.customers.find(c=>c.rid===r.id&&c.phone===phone);
        if(!c){let code;do code=(name[0]+(name.split(' ')[1]||name)[0]).toUpperCase().replace(/[^A-Z]/g,'X')+'-'+crypto.randomBytes(3).toString('hex').slice(0,4).toUpperCase();while(db.customers.some(x=>x.code===code));
          c={id:id(),rid:r.id,name,phone,email,birthday:str(b.birthday,20),code,points:0,redeemed:false,created:Date.now(),expires:Date.now()+(r.validDays||14)*864e5};db.customers.push(c);save()}
        return out(res,200,{code:c.code,name:c.name,expires:c.expires,redeemed:c.redeemed,points:c.points});
      }
      if(act==='chat'){if(limited(ip,30))throw Object.assign(new Error('Slow down a little'),{code:429});return out(res,200,await chat(r,b.messages))}
      if(act==='order'){
        if(r.ordersOpen===false)throw new Error('Sorry, we are not taking orders right now');
        const c=db.customers.find(c=>c.rid===r.id&&c.code===str(b.code).toUpperCase());
        const referralCode=str(b.referralCode,30).toUpperCase(),referrer=referralCode?db.customers.find(x=>x.rid===r.id&&x.code===referralCode):null;
        const items=(Array.isArray(b.items)?b.items:[]).map(i=>{const mi=r.menu.find(x=>x.name===i.name);return mi&&{name:mi.name,price:mi.price,qty:Math.min(20,Math.max(1,parseInt(i.qty)||1))}}).filter(Boolean);
        if(!items.length)throw new Error('Cart is empty');
        const guestPhone=str(b.phone,25).replace(/[^\d+]/g,'');if(guestPhone&&guestPhone.replace(/\D/g,'').length<7)throw new Error('Enter a valid phone number for order updates');
        const buyerPhone=c?c.phone:guestPhone,phoneDigits=String(buyerPhone||'').replace(/\D/g,'');
        if(referralCode){if(!referrer)throw new Error('That referral code is not valid');if(!buyerPhone||phoneDigits.length<7)throw new Error('Enter a valid phone number to use a referral code');if(referrer.id===(c&&c.id)||String(referrer.phone||'').replace(/\D/g,'')===phoneDigits)throw new Error('You cannot use your own referral code');if(db.orders.some(x=>x.rid===r.id&&String(x.phone||'').replace(/\D/g,'')===phoneDigits))throw new Error('Referral rewards are only available on a friend’s first order');if(!r.referralReward||Number(r.referralReward.value)<=0)throw new Error('This restaurant has not enabled referral rewards');}
        const itemsTotal=+items.reduce((sum,i)=>sum+i.price*i.qty,0).toFixed(2),orderId=id();
        let appliedReferralReward=null,discount=0;
        if(c&&Array.isArray(c.referralRewards)){const reward=c.referralRewards.find(x=>!x.redeemedAt&&!x.reservedOrderId&&Number(x.value)>0);if(reward){discount=reward.type==='percent'?+(itemsTotal*Math.min(100,Number(reward.value))/100).toFixed(2):Math.min(itemsTotal,Number(reward.value));discount=+Math.max(0,discount).toFixed(2);if(discount>0){reward.reservedOrderId=orderId;appliedReferralReward={type:reward.type,value:reward.value,discount};}}}
        const receiptToken=crypto.randomBytes(32).toString('hex');
        const o={id:orderId,rid:r.id,customer:c?c.name:'Guest',phone:buyerPhone||'',code:c?c.code:'',table:str(b.table,20),note:str(b.note,200),items,subtotal:itemsTotal,discount,total:+(itemsTotal-discount).toFixed(2),appliedReferralReward,status:'new',created:Date.now(),receiptTokenHash:crypto.createHash('sha256').update(receiptToken).digest('hex'),customerConfirmedAt:null,referralReferrerId:referralCode?referrer.id:null,referralCode:referralCode||'',referralRewardSnapshot:referralCode?{type:r.referralReward.type==='percent'?'percent':'fixed',value:Number(r.referralReward.value)}:null,referralRewardIssued:false};
        db.orders.push(o);if(c)c.points+=50;save();return out(res,200,{ok:true,id:o.id,receiptToken,total:o.total,subtotal:o.subtotal,discount:o.discount,appliedReferralReward,points:c?c.points:0});
      }
      if(act==='track'&&req.method==='GET'){
        const order=db.orders.find(x=>x.id===str(u.searchParams.get('order'),40)&&x.rid===r.id);
        const token=str(u.searchParams.get('token'),100),hash=crypto.createHash('sha256').update(token).digest('hex');
        if(!order||!order.receiptTokenHash||order.receiptTokenHash!==hash)throw Object.assign(new Error('Order tracking link is invalid'),{code:404});
        return out(res,200,{status:order.status,confirmed:!!order.customerConfirmedAt,confirmedAt:order.customerConfirmedAt||null,created:order.created});
      }
      if(act==='confirm'&&req.method==='POST'){
        const order=db.orders.find(x=>x.id===str(b.orderId,40)&&x.rid===r.id);
        const token=str(b.token,100),hash=crypto.createHash('sha256').update(token).digest('hex');
        if(!order||!order.receiptTokenHash||order.receiptTokenHash!==hash)throw Object.assign(new Error('Order confirmation link is invalid'),{code:404});
        if(order.customerConfirmedAt)return out(res,200,{ok:true,alreadyConfirmed:true});
        if(order.status!=='done')throw Object.assign(new Error('The restaurant has not marked this order ready yet'),{code:409});
        order.customerConfirmedAt=Date.now();save();return out(res,200,{ok:true,confirmedAt:order.customerConfirmedAt});
      }
      if(act==='review'&&req.method==='POST'){
        const order=db.orders.find(x=>x.id===str(b.orderId,40)&&x.rid===r.id);
        const token=str(b.token,100),hash=crypto.createHash('sha256').update(token).digest('hex');
        if(!order||!order.receiptTokenHash||order.receiptTokenHash!==hash)throw Object.assign(new Error('Review link is invalid'),{code:404});
        if(!order.customerConfirmedAt)throw Object.assign(new Error('Please confirm that you received your food first'),{code:403});
        if(db.reviews.some(x=>x.orderId===order.id))throw Object.assign(new Error('A review has already been submitted for this order'),{code:409});
        db.reviews.push({id:id(),rid:r.id,orderId:order.id,customer:order.customer,rating:Math.min(5,Math.max(1,parseInt(b.rating)||5)),text:str(b.text,500),created:Date.now()});save();return out(res,200,{ok:true})}
    }
    out(res,404,{error:'Not found'});
  }catch(e){out(res,e.code>=400?e.code:400,{error:e.message})}
});
init().then(()=>server.listen(PORT,()=>console.log('EL Restaurant OS on :'+PORT+(SB?' [Supabase storage]':' [local file storage]')+(KEY?'':'  (set GROQ_API_KEY to enable AI chat)')))).catch(e=>{console.error(e.message);process.exit(1)});
