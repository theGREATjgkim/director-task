// Firebase 설정은 config.js에서 읽습니다.
const firebaseConfig = { apiKey:"", authDomain:"", projectId:"", appId:"", ...window.FIREBASE_CONFIG };

const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const today=()=>new Date().toLocaleDateString("sv-SE");
const paintDate=()=>{const e=$("hDate");if(e)e.textContent=new Date().toLocaleDateString("ko-KR",{month:"long",day:"numeric",weekday:"long"})};
const okLink=u=>/^https:\/\/(drive|docs)\.google\.com\//.test(u||"");
const STEPS=["접수대장 기록","피·가해 학생 상태확인","긴급조치 통보문 교부","학교장 보고","학생작성 확인서","보호자 통보","학부모작성 확인서","피·가해 학생 분리 조치","교육지원청 유선 보고 및 조사 일정 조정","사안접수 보고서 발송","교육청 공문 접수","학생/학부모에게 조사일정 안내","사안조사 완료","관계조정 신청서 및 동의서 제출","학교장 자체해결 동의서","전담기구 회의 개최","전담기구 결과 보고","심의위원회 요청 공문 발송","심의위원회 개최 공문 접수","심의위원회 조치결과 공문 접수","조치완료","종결"];
const PHASES=[["접수·초기대응",0,10],["사안조사",10,13],["관계조정·전담기구",13,17],["심의위원회",17,20],["조치·종결",20,22]];
const ETC=["접수","사실확인","학부모 통보","종결"];
const kindOf=x=>x.kind||"sv";
const names=c=>kindOf(c)==="etc"?ETC:STEPS;
const route=c=>names(c).map((_,i)=>i).filter(i=>!(kindOf(c)==="sv"&&c.self&&i>=17&&i<20));
const isOn=x=>!!(x&&(x.done||x.na||(x.v&&x.g)));
// 7번(학부모작성 확인서)·14·15번(관계조정 신청서·학교장 자체해결 동의서)은 체크하지 않아도 다음 단계로 진행
const isOpt=(c,i)=>kindOf(c)==="sv"&&(i===6||i===13||i===14);
// 단계 구성이 바뀔 때마다 판 번호를 올리고, 이전 판의 완료 기록을 새 번호로 옮김
const VER=5;
// 2·3판(22단계) 기준의 진행 경로. 이전 판 변환에만 사용하므로 바꾸지 않음
const route22=c=>[...Array(22).keys()].filter(i=>!(c.self&&i>=17&&i<20));
// 2판: 3번 "긴급조치 통보문 교부" 추가
const toV2=c=>{
  if(c.ver>=2)return c;
  const prog=Object.fromEntries(Object.entries(c.prog||{}).map(([i,v])=>[+i>=2?+i+1:+i,v]));
  // 이미 종결까지 마친 사안은 새 단계 때문에 다시 열리지 않도록 처리
  if(route22(c).every(i=>[2,5,13,14].includes(i)||isOn(prog[i])))prog[2]={note:"단계 추가 전에 완료된 사안",done:false,na:true,at:""};
  return {...c,prog,ver:2};
};
// 3판: "보호자 통보"를 6번으로, "학부모작성 확인서"를 7번으로 (완료 기록도 함께 이동)
const toV3=c=>{
  if(c.ver>=3)return c;
  const v2=toV2(c),prog={...v2.prog},a=prog[5],b=prog[6];
  delete prog[5];delete prog[6];
  if(b)prog[5]=b;
  if(a)prog[6]=a;
  return {...v2,prog,ver:3};
};
// 4판: 10번 "사안접수 보고서 발송" 추가 (기존 10번 이후 기록은 한 칸 뒤로)
const toV4=c=>{
  if(c.ver>=4)return c;
  const old=c.prog||{},prog=Object.fromEntries(Object.entries(old).map(([i,v])=>[+i>=9?+i+1:+i,v]));
  if(route22(c).every(i=>[6,13,14].includes(i)||isOn(old[i])))prog[9]={note:"단계 추가 전에 완료된 사안",done:false,na:true,at:""};
  return {...c,prog,ver:4};
};
// 5판: 11번 "교육청과 조사일정 조율" 삭제 (9번과 중복). 이후 기록은 한 칸 앞으로, 11번에 남긴 기록은 이전 진행 기록으로 옮김
const toV5=c=>{
  if(c.ver>=5)return c;
  const old=c.prog||{},x=old[10],prog=Object.fromEntries(Object.entries(old).filter(([i])=>+i!==10).map(([i,v])=>[+i>10?+i-1:+i,v]));
  const kept=x&&(isOn(x)||x.note)?[{date:show(x.at||x.date),note:`[삭제된 11번 단계: 조사일정 통보·조율] ${isOn(x)?"완료":"미완료"}${x.note?" · "+x.note:""}`}]:[];
  return {...c,prog,...(kept.length?{history:[...(c.history||[]),...kept]}:{}),ver:5};
};
const migrate=c=>kindOf(c)!=="sv"||c.ver>=VER?c:toV5(toV4(toV3(c)));
const state=c=>{const all=route(c),pr=c.prog||{};let pos=all.findIndex(i=>!isOpt(c,i)&&!isOn(pr[i]));if(pos<0)pos=all.length;
  const list=all.filter((i,k)=>k>=pos||!isOpt(c,i)||isOn(pr[i])),done=list.filter(i=>isOn(pr[i]));
  return {all,list,pr,pos,n:done.length,last:done.length?done[done.length-1]:null,next:all[pos]}};
const now=()=>new Date().toLocaleString("sv-SE").slice(0,16).replace(" ","T");
// 기록 시각(초 단위)과 변경 이력. 이력은 추가만 되고 화면에서 고치거나 지울 수 없음
const stamp=t=>new Date(t??Date.now()).toLocaleString("sv-SE");
const addLog=(x,list)=>{list=[].concat(list);return list.length?{...x,log:[...(x.log||[]),...list.map(a=>({t:stamp(),a}))]}:x};
const diff=(o,n,labels)=>Object.entries(labels).filter(([k])=>(o[k]||"")!==(n[k]||"")).map(([k,l])=>`${l} 수정: '${show(o[k])}' → '${show(n[k])}'`);
const show=v=>String(v||"").replace(/^(\d{4}-\d\d-\d\d)T/,"$1 ")||"없음";
const memoAt=x=>x.at?stamp(x.at):x.date||"";
const logHtml=x=>[...(x.log||[])].reverse().map(l=>`<div class="item"><small>${esc(l.t)}</small>\n${esc(l.a)}</div>`).join("")||"<small>이 기능을 추가한 뒤의 변경부터 기록됩니다.</small>";
const CASE_F=c=>({no:"사안번호",at:"접수일시",victim:kindOf(c)==="etc"?"관련 학생":"피해 학생",offender:"가해 학생",summary:kindOf(c)==="etc"?"사안개요":"사건개요",report:kindOf(c)==="etc"?"접수 내용":"신고 내용"});
const TASK_F={name:"업무명",date:"예정일",status:"진행 현황"};
const editTask=(t,v)=>{const n={...t,...v};if(n.status!==t.status)n.doneAt=n.status==="완료"?stamp():"";return addLog(n,diff(t,n,TASK_F))};
const setStep=(c,i,v)=>({...c,prog:{...c.prog,[i]:{note:"",...c.prog?.[i],...v}}});
const check=(c,i,on)=>{const x=c.prog?.[i]||{},nm=`${+i+1}. ${names(c)[i]}`;
  return addLog(setStep(c,i,{done:on,na:false,v:false,g:false,at:on?now():"",rec:on?stamp():"",date:""}),on?`[${nm}] 완료 처리`:`[${nm}] 완료 취소 (취소 전 완료 일시: ${show(x.at||x.date)})`)};
const data={cases:[],memos:[],tasks:[]};
const loaded=new Set(); // 서버에서 불러오기를 마친 항목
const onFile=location.protocol==="file:";
const readCfg=t=>Object.fromEntries(["apiKey","authDomain","projectId","appId"].map(k=>[k,(t.match(new RegExp(k+`["']?\\s*:\\s*["']([^"']+)`))||[])[1]||""]));
if(!firebaseConfig.apiKey)try{Object.assign(firebaseConfig,readCfg(localStorage.getItem("fbcfg")||""))}catch{}
const live=!!firebaseConfig.apiKey&&!onFile;
function setup(){
  if(window.FIREBASE_CONFIG?.apiKey)return alert("Firebase 설정은 config.js로 고정되어 있어 여기서 바꿀 수 없습니다.");
  const t=prompt("Firebase 콘솔의 firebaseConfig 내용을 통째로 붙여넣으세요.");if(t===null)return;
  const c=readCfg(t);if(Object.values(c).some(v=>!v))return alert("apiKey, authDomain, projectId, appId를 모두 포함해 붙여넣어 주세요.");
  if(!/\.(firebaseapp\.com|web\.app)$/.test(c.authDomain))return alert("authDomain 형식이 올바르지 않습니다.");
  if(!confirm(`프로젝트 '${c.projectId}'에 연결합니다. 본인이 만든 Firebase 프로젝트가 맞습니까?`))return;
  try{localStorage.setItem("fbcfg",JSON.stringify(c));location.reload()}catch{alert("설정을 저장하지 못했습니다.")}
}
const HELP={"auth/unauthorized-domain":`Firebase 콘솔 > Authentication > 설정 > 승인된 도메인에 '${location.hostname}'을 추가하세요.`,"auth/operation-not-allowed":"Authentication > 로그인 방법에서 Google을 사용 설정하세요.","auth/configuration-not-found":"Firebase 콘솔에서 Authentication을 시작하고 Google 로그인을 켜세요.","auth/popup-blocked":"브라우저의 팝업 차단을 해제하세요.","auth/popup-closed-by-user":"로그인 창이 닫혔습니다. 다시 시도하세요.","auth/operation-not-supported-in-this-environment":"웹 주소(https)로 접속해 Chrome 또는 Safari에서 여세요."};
let fb,auth,db,user,token="",exp=0,view="memos",memoKind="sv";
const TK="dtok";
const driveLeft=()=>Math.floor((exp-Date.now())/60000);
const driveOn=()=>!!token&&driveLeft()>0;
const driveText=()=>!live?"체험 모드(드라이브 사용 안 함)":!user?"로그인 필요":driveOn()?`연결됨 · 약 ${driveLeft()}분 남음`:"연결 안 됨 (눌러서 연결)";
function drvPaint(){
  const b=$("drv");if(!b)return;
  if(!live||!user){b.hidden=true;return}
  b.hidden=false;b.className=driveOn()?"on":"off";
  b.innerHTML=driveOn()?`<i></i>드라이브 연결됨<br><small>${driveLeft()}분 남음</small>`:`<i></i>드라이브 연결 필요<br><small>눌러서 연결</small>`;
}
const setTok=(t,e)=>{token=t;exp=e;try{t?sessionStorage.setItem(TK,JSON.stringify({t,e})):sessionStorage.removeItem(TK)}catch{}drvPaint()};
const GCID="949007993127-invmopsre9sq3mdparb5p60ldes9c7pn.apps.googleusercontent.com";
const gisLoad=()=>new Promise((ok,no)=>{if(window.google?.accounts?.oauth2)return ok();const t=document.createElement("script");t.src="https://accounts.google.com/gsi/client";t.onload=ok;t.onerror=()=>no(new Error("구글 인증 스크립트를 불러오지 못했습니다."));document.head.appendChild(t)});
async function gisToken(prompt){
  await gisLoad();
  const r=await new Promise((ok,no)=>{
    const c=google.accounts.oauth2.initTokenClient({client_id:GCID,scope:"https://www.googleapis.com/auth/drive.file",hint:user?.email||"",
      callback:x=>x.error?no(new Error(x.error_description||x.error)):ok(x),error_callback:e=>no(new Error(e.type||"popup_error"))});
    c.requestAccessToken({prompt});
  });
  setTok(r.access_token,Date.now()+(Number(r.expires_in||3600)-300)*1000);
}
// 드라이브 연결 보장: 먼저 조용히 갱신(prompt:none)을 시도하고, 안 되면 연결창을 띄움
async function driveEnsure(){
  if(driveOn())return;
  try{await gisToken("none")}catch{await gisToken("")}
}
let renewing=0,lastTry=0;
async function autoRenew(){
  if(!live||!user||renewing||(driveOn()&&driveLeft()>6)||Date.now()-lastTry<60000)return;
  renewing=1;lastTry=Date.now();
  try{await gisToken("none")}catch{}
  renewing=0;drvPaint();
}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)autoRenew()});
setInterval(()=>{drvPaint();autoRenew();paintDate()},30000);

let put=async(type,o)=>{const a=data[type],i=a.findIndex(x=>x.id===o.id);i<0?a.push(o):a[i]=o;persist();render()};
let del=async(type,id)=>{data[type]=data[type].filter(x=>x.id!==id);persist();render()};
const persist=()=>{try{sessionStorage.setItem("board",JSON.stringify(data))}catch{alert("저장 공간에 저장하지 못했습니다.")}};

async function signIn(){
  const p=new fb.GoogleAuthProvider();p.addScope("https://www.googleapis.com/auth/drive.file");if(user?.email)p.setCustomParameters({login_hint:user.email});
  const r=await fb.signInWithPopup(auth,p);
  setTok(fb.GoogleAuthProvider.credentialFromResult(r).accessToken,Date.now()+55*60000);
}
async function api(url,opt={}){
  const r=await fetch(url,{...opt,headers:{Authorization:"Bearer "+token,...opt.headers}});
  if(!r.ok){if(r.status===401)setTok("",0);const t=await r.json().catch(()=>({}));throw new Error("드라이브 오류 "+r.status+" "+(t.error?.message||""))}return r;
}
async function folderId(){
  const F="application/vnd.google-apps.folder",name=cfg("folder","생활상담부장 업무 보드").replace(/['\\]/g,"");
  const q=encodeURIComponent(`name='${name}' and mimeType='${F}' and trashed=false`);
  const found=(await (await api("https://www.googleapis.com/drive/v3/files?q="+q)).json()).files[0];
  if(found)return found.id;
  const r=await api("https://www.googleapis.com/drive/v3/files",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,mimeType:F})});
  return (await r.json()).id;
}
async function upload(file,parent){
  const s=await api("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,webViewLink",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:file.title||file.name,parents:[parent]})});
  const loc=s.headers.get("Location")||"";if(!loc.startsWith("https://www.googleapis.com/"))throw new Error("업로드 주소가 올바르지 않습니다.");
  return (await api(loc,{method:"PUT",body:file})).json();
}

const caseName=id=>data.cases.find(c=>c.id===id)?.no||"사안 미지정";
const TRASH='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6"/></svg>';
const delBtn=(t,id)=>`<button class="ic" data-del="${esc(t)}|${esc(id)}" title="삭제" aria-label="삭제">${TRASH}</button>`;
function caseCard(c){
  const {list,pr,n,next,last}=state(c),nm=names(c);
  const who=kindOf(c)==="etc"?c.victim||"-":`${c.victim||"-"} / ${c.offender||"-"}`;
  const top=`<div class="cl"><span class="one"><b>${esc(c.no)}</b> · ${esc(who)}</span><button class="sm" data-open="${esc(c.id)}">상세</button></div>`;
  if(next===undefined)return `<div class="item cs" data-card="${esc(c.id)}">${top}</div>`;
  const day=last===null?"":(pr[last].at||pr[last].date||"").slice(5,10);
  return `<div class="item cs" data-card="${esc(c.id)}">${top}<div class="one">${esc(c.summary||c.report||"개요 없음")}</div><div class="cl"><small class="one">상황: <b>${last===null?"없음":nm[last]}</b> ${esc(day)} (${n}/${list.length})</small><label class="one"><input type="checkbox" data-next="${esc(c.id)}"> ${nm[next]}</label></div><div class="bar"><i style="width:${n/list.length*100}%"></i></div></div>`;
}
function caseList(el,k){
  const mine=data.cases.filter(c=>kindOf(c)===k),open=mine.filter(c=>state(c).next!==undefined),done=mine.filter(c=>state(c).next===undefined);
  const was=$(el).querySelector(".fin")?.open;
  $(el).innerHTML=(open.map(caseCard).join("")||"<small>진행 중인 사안이 없습니다.</small>")+(done.length?`<details class="fin" ${was?"open":""}><summary>완료 ${done.length}건</summary>${done.map(caseCard).join("")}</details>`:"");
}
const memoBody=x=>`<small>${esc(memoAt(x))} | ${esc(caseName(x.caseId))} ${esc(x.who)}</small>\n${esc(x.text)}\n${(x.files||[]).map(v=>okLink(v.webViewLink)?`<a href="${esc(v.webViewLink)}" target="_blank" rel="noopener noreferrer">${esc(v.name)}</a>`:esc(v.name)+" (체험 모드: 파일 미저장)").join("\n")}\n${(x.ai||[]).map(a=>`<b>요약 (${esc(a.name)})</b>${a.at?` <small>${esc(a.at)}</small>`:""}\n${esc(a.summary)}\n<details><summary>전사문 보기</summary>${esc(a.transcript)}</details>`).join("")}`;
function render(){
  data.cases=data.cases.map(migrate);
  document.querySelectorAll(".caseSel").forEach(s=>{const v=s.value;s.innerHTML=`<option value="">${s.id==="dFilter"?"전체":"사안번호 선택 안 함"}</option>`+data.cases.filter(c=>!s.dataset.kind||kindOf(c)===s.dataset.kind).map(c=>`<option value="${esc(c.id)}">${esc(c.no)}</option>`).join("");s.value=v});
  caseList("cases","sv");caseList("eCases","etc");
  const taskRow=t=>{const d=Math.round((new Date(t.date)-new Date(today()))/864e5),done=t.status==="완료",late=d<0&&!done;
    const md=esc((t.date||"").slice(5).replace("-","/")),dd=done||isNaN(d)?"":d===0?" · D-day":d>0?` · D-${d}`:` · D+${-d}`;
    return `<div class="item row tk${late?" od":d===0&&!done?" td":""}"><span class="nm" title="${esc(t.name)}">${esc(t.name)}<small class="${late?"late":""}">${md}${dd}</small></span><select data-status="${esc(t.id)}">${["예정","진행 중","완료"].map(s=>`<option ${s===t.status?"selected":""}>${s}</option>`).join("")}</select><button class="ic" style="color:#3d524d" data-tedit="${esc(t.id)}" title="수정" aria-label="수정">✎</button>${delBtn("tasks",t.id)}</div>`};
  const tWas=$("tasks").querySelector(".fin")?.open,openT=data.tasks.filter(t=>t.status!=="완료").sort((a,b)=>a.date.localeCompare(b.date)),doneT=data.tasks.filter(t=>t.status==="완료").sort((a,b)=>b.date.localeCompare(a.date));
  $("tasks").innerHTML=(openT.map(taskRow).join("")||`<small>${doneT.length?"진행 중인 업무가 없습니다.":"교육이나 업무를 예정일과 함께 추가하세요."}</small>`)+(doneT.length?`<details class="fin" ${tWas?"open":""}><summary>완료 ${doneT.length}건</summary>${doneT.map(taskRow).join("")}</details>`:"");
  const left=k=>data.cases.filter(c=>kindOf(c)===k&&state(c).next!==undefined).length;
  const pill=(l,n,go)=>`<button type="button" class="pr" data-go="${go}"><span>${l}</span><b>${n}</b></button>`;
  $("cnt").innerHTML=pill("학교폭력 진행",left("sv"),"cases")+pill("기타사안 진행",left("etc"),"eCases")+pill("남은 업무",data.tasks.filter(t=>t.status!=="완료").length,"tasks");
  paintDate();
  const f=$("dFilter").value;
  const L=data[view].filter(x=>(!f||x.caseId===f)&&(view!=="memos"||kindOf(x)===memoKind)).sort((a,b)=>b.date.localeCompare(a.date));
  $("dSub").textContent=`총 ${L.length}건`;
  $("dList").innerHTML=L.map(x=>`<div class="item">${memoBody(x)}<div class="acts">${x.pending?.length?`<button data-retry="${esc(x.id)}">전사 다시 시도</button>`:""}${delBtn(view,x.id)}</div></div>`).join("")||"<small>저장된 기록이 없습니다.</small>";
}

document.addEventListener("click",e=>{
  if(e.target.dataset.print!==undefined)return window.print();
  if(e.target.dataset.regclose!==undefined)return $("reg").close();
  const k=e.target.dataset.reg;if(!k)return;
  const etc=k==="etc",head=["연번","사안번호","접수일시",etc?"관련 학생":"피해 학생",...(etc?[]:["가해 학생"]),"개요","접수·신고 내용","진행 상황"];
  const rows=data.cases.filter(c=>kindOf(c)===k).sort((a,b)=>(a.at||"").localeCompare(b.at||"")).map((c,i)=>{const {list,n,next,last}=state(c);return [i+1,c.no,(c.at||"").replace("T"," "),c.victim,...(etc?[]:[c.offender]),c.summary,c.report,next===undefined?"완료":n?`${names(c)[last]} (${n}/${list.length})`:"접수 전"]});
  $("reg").dataset.kind=k;
  $("reg").innerHTML=`<div class="mh"><div class="tt"><div class="mt">${etc?"기타":"학교폭력"} 사안 접수대장</div><div class="ms">출력일 ${today()} · 총 ${rows.length}건</div></div><div class="btns"><button data-print>인쇄 / PDF 저장</button><button class="x" aria-label="닫기" data-regclose>✕</button></div></div><div class="rb"><div class="tw"><table><thead><tr>${head.map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div></div>`;
  $("reg").showModal();
});
// 헤더의 건수를 누르면 해당 카드로 이동
$("cnt").onclick=e=>{
  const id=e.target.closest("[data-go]")?.dataset.go,s=id&&$(id).closest("section");if(!s)return;
  s.scrollTop=0;s.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"auto":"smooth",block:"start"});
};
$("reg").onclick=e=>{if(e.target.id==="reg")$("reg").close()};
const uid=()=>crypto.randomUUID();
const need=()=>{if(live&&!user){alert("먼저 Google 로그인을 해주세요.");return true}};
const run=(id,fn)=>$(id).onclick=async()=>{if(need())return;const b=$(id);b.disabled=true;try{await fn()}catch(e){alert("저장하지 못했습니다: "+e.message)}b.disabled=false};
let editing,isNew;
function paint(){
  const et=kindOf(editing)==="etc";
  $("mtT").textContent=editing.no||"새 사안 접수";
  $("mtS").textContent=(et?"기타 사안":"학교폭력 사안")+(editing.victim?` · ${editing.victim}${!et&&editing.offender?" / "+editing.offender:""}`:"");
  if(isNew){$("ePr").innerHTML="<small>사안 정보를 저장하면 진행 체크를 시작할 수 있습니다.</small>";return}
  if($("eLog")){$("eLog").hidden=false;$("eLog").innerHTML=`<summary>기록 이력 (${editing.log?.length||0}건)</summary>${logHtml(editing)}`}
  const {all,list,pr,pos,n,next}=state(editing),etc=kindOf(editing)==="etc",nm=names(editing);
  $("ePr").innerHTML=`<p><b>진행 현황 ${n}/${list.length}</b>${etc?"":`<br><label><input type="checkbox" id="eSelf" ${editing.self?"checked":""}> 학교장 자체해결 사안 (심의위원회 단계 제외)</label>`}</p>`+(etc?[["처리 단계",0,4]]:PHASES).map(([name,a,b])=>{const ids=all.filter(i=>i>=a&&i<b);if(!ids.length)return "";return `<details class="ph" style="--c:${{0:"#f9c9b6",10:"#f5dc92",13:"#cfe6b8",17:"#d9ccf3",20:"#cfe8f7"}[a]}" ${ids.includes(next)?"open":""}><summary>${name} (${ids.filter(i=>isOn(pr[i])).length}/${ids.filter(i=>list.includes(i)).length})</summary>${ids.map(i=>{const k=all.indexOf(i),on=isOn(pr[i]),opt=isOpt(editing,i),can=opt?on||k<=pos:k===pos||(on&&!all.slice(k+1).some(j=>!isOpt(editing,j)&&isOn(pr[j])));return `<div class="step ${on?"ok":k===pos?"cur":""}"><label><input type="checkbox" data-chk="${i}" ${on?"checked":""} ${can?"":"disabled"}> ${i+1}. ${nm[i]}${opt?" <small>(생략 가능)</small>":""}</label><small>${on?esc((pr[i].at||pr[i].date||"").replace("T"," ")):""}</small><button data-note="${i}">${pr[i]?.note?"기록 ●":"기록"}</button></div>`}).join("")}</details>`}).join("");
}
function memoBox(c){
  const m=data.memos.filter(x=>x.caseId===c.id).sort((a,b)=>(b.at||0)-(a.at||0));
  return isNew?`<details class="info" id="eLog" hidden></details>`:`<details class="info"><summary>사안 메모 (${m.length}건)</summary>${m.map(x=>`<div class="item">${memoBody(x)}</div>`).join("")||"<small>이 사안번호로 저장한 메모가 없습니다.</small>"}</details><details class="info" id="eLog"></details>`;
}
function openCase(c){
  $("cdlg").dataset.kind=kindOf(c);
  editing=c;isNew=!c.no;const etc=kindOf(c)==="etc";
  const field=(id,label,v,type="text")=>`<label class="f">${label}<input id="${id}" type="${type}" value="${esc(v)}"></label>`;
  const area=(id,label,v,rows)=>`<label class="f">${label}<textarea id="${id}" rows="${rows}">${esc(v)}</textarea></label>`;
  $("cdlg").innerHTML=`<div class="mh"><div class="tt"><div class="mt" id="mtT"></div><div class="ms" id="mtS"></div></div><button class="x" id="eX" aria-label="닫기">✕</button></div><div class="mbody"><details class="info" ${isNew?"open":""}><summary>사안 상세정보</summary><div class="g2">${field("eNo","사안번호",c.no)}${field("eAt","접수일시",c.at,"datetime-local")}</div>`+
  (etc?field("eV","관련 학생 (학년·반·이름)",c.victim):`<div class="g2">${field("eV","피해 학생 (학년·반·이름)",c.victim)}${field("eO","가해 학생",c.offender)}</div>`)+
  area("eS",etc?"사안개요":"사건개요",c.summary,3)+area("eR",etc?"접수 내용":"신고 내용",c.report,5)+`<button class="go" id="eSave">사안 정보 저장</button></details><div id="ePr"></div>`+memoBox(c)+
  (c.history?.length?`<details class="info"><summary>이전 진행 기록</summary>${c.history.map(h=>`<div class="item">${esc(h.date)} ${esc(h.note)}</div>`).join("")}</details>`:"")+
  `</div><div class="mfoot"><button id="eClose">닫기</button>${!isNew&&etc?'<button class="go" id="eConv">학폭 사안으로 전환</button>':""}${isNew?"":delBtn("cases",c.id)}</div>`;
  paint();$("cdlg").showModal();
  $("eClose").onclick=$("eX").onclick=()=>$("cdlg").close();
  if($("eConv"))$("eConv").onclick=async()=>{
    if(!confirm("학교폭력 사안으로 전환할까요? 진행 단계는 처음부터 시작하며, 기존 단계는 이전 기록에 남습니다."))return;
    const old=Object.entries(editing.prog||{}).filter(([,v])=>isOn(v)||v.note).map(([i,v])=>({date:show(v.at||today()),note:`[기타] ${ETC[i]} ${v.note||""}`}));
    const n=addLog({...editing,kind:"sv",ver:VER,prog:{},history:[...(editing.history||[]),...old,{date:stamp(),note:"기타 사안에서 전환"}]},"기타 사안에서 학교폭력 사안으로 전환");
    try{await put("cases",n);for(const m of data.memos.filter(m=>m.caseId===n.id))await put("memos",{...m,kind:"sv"});$("cdlg").close();openCase(n)}catch(e){alert("전환하지 못했습니다: "+e.message)}
  };
  run("eSave",async()=>{
    let no=$("eNo").value.trim();
    if(!no&&kindOf(editing)==="etc"){const d=($("eAt").value||today()).slice(0,10).replaceAll("-","");no=d+"-"+(Math.max(0,...data.cases.filter(c=>c.no?.startsWith(d+"-")).map(c=>+c.no.slice(9)||0))+1);$("eNo").value=no}
    if(!no)return alert("사안번호를 입력하세요.");
    const next={...editing,no,at:$("eAt").value,victim:$("eV").value,offender:$("eO")?.value||"",summary:$("eS").value,report:$("eR").value};
    editing=addLog(next,isNew?"사안 접수 등록":diff(editing,next,CASE_F(editing)));
    await put("cases",editing);isNew=false;$("eSave").closest("details").open=false;paint();
  });
}
const save=c=>{editing=c;put("cases",c).catch(e=>alert("저장하지 못했습니다: "+e.message));paint()};
$("cdlg").onchange=e=>{
  const i=e.target.dataset.chk;
  if(i!==undefined)save(check(editing,+i,e.target.checked));
  else if(e.target.id==="eSelf")save(addLog({...editing,self:e.target.checked},`학교장 자체해결 사안 ${e.target.checked?"지정":"해제"}`));
};
$("cdlg").onclick=e=>{
  const i=e.target.dataset.note;if(i===undefined)return;
  const x=editing.prog?.[i]||{},done=isOn(x);
  $("ndlg").innerHTML=`<p><b>${names(editing)[i]}</b></p>${done?`<label class="f">완료 일시 (필요할 때만 수정)<input type="datetime-local" id="nAt" value="${esc(x.at||(x.date?x.date+"T00:00":""))}"></label>`:""}<label class="f">기록 내용<textarea id="nText" rows="6">${esc(x.note)}</textarea></label>${x.rec||x.noteAt?`<p><small>${[x.rec&&"완료 체크한 시각 "+esc(x.rec),x.noteAt&&"기록 저장 시각 "+esc(x.noteAt)].filter(Boolean).join("<br>")}</small></p>`:""}<button class="go" id="nSave">기록 저장</button> <button id="nClose">닫기</button>`;
  $("nClose").onclick=()=>$("ndlg").close();
  $("nSave").onclick=()=>{const note=$("nText").value,was=x.note||"",at0=x.at||(x.date?x.date+"T00:00":""),at=done?$("nAt").value:at0,nm=`[${+i+1}. ${names(editing)[i]}]`,l=[];
    if(note!==was)l.push(was?`${nm} 기록 수정 (수정 전: ${was})`:`${nm} 기록 입력`);
    if(at!==at0)l.push(`${nm} 완료 일시 수정: '${show(at0)}' → '${show(at)}'`);
    if(l.length)save(addLog(setStep(editing,i,{note,...(note!==was?{noteAt:stamp()}:{}),...(done?{at}:{})}),l));$("ndlg").close()};
  $("ndlg").showModal();
};
$("cNew").onclick=()=>{if(!need())openCase({id:uid(),at:now(),history:[],ver:VER})};
$("eNew").onclick=()=>{if(!need())openCase({id:uid(),at:now(),history:[],kind:"etc"})};
run("tAdd",async()=>{if(!$("tName").value||!$("tDate").value)return alert("업무명과 예정일을 입력하세요.");await put("tasks",addLog({id:uid(),name:$("tName").value,date:$("tDate").value,status:"예정"},"업무 등록"));$("tName").value=""});
const cfg=(k,d="")=>{try{return localStorage.getItem(k)||d}catch{return d}};
const G="https://generativelanguage.googleapis.com";
try{const o=sessionStorage.getItem("gkey");if(o){if(!localStorage.getItem("gkey"))localStorage.setItem("gkey",o);sessionStorage.removeItem("gkey")}}catch{}
const getKey=()=>cfg("gkey");
$("keyBtn").onclick=()=>{
  const f=(id,l,v,t="text")=>`<label class="f">${l}<input id="${id}" type="${t}" value="${esc(v)}" autocomplete="off"></label>`;
  $("set").innerHTML=`<h2>관리 설정</h2><p><small>설정과 AI 키는 이 기기의 브라우저에만 저장됩니다.</small></p><p><b>드라이브 상태</b> <span id="sStat">${driveText()}</span><br><small>드라이브 연결은 약 1시간마다 만료되지만, 구글에 로그인된 상태라면 자동으로 갱신됩니다. 자동 갱신이 안 되면 상태바의 연결 버튼을 눌러 주세요.</small></p>`+f("sKey","Gemini API 키",getKey(),"password")+f("sModel","AI 모델",cfg("model","gemini-3.8-flash"))+f("sDir","드라이브 폴더 이름",cfg("folder","생활상담부장 업무 보드"))+`<div class="row"><button class="go" id="sSave">저장</button><button id="sDrive">드라이브 연결·확인</button><button id="sAi">AI 키 확인</button><button id="sFb">Firebase 설정</button><button id="sClose">닫기</button></div><p id="sMsg"></p>`;
  const keep=()=>{try{for(const [k,id] of [["gkey","sKey"],["model","sModel"],["folder","sDir"]])localStorage.setItem(k,$(id).value.trim());return true}catch{$("sMsg").textContent="저장하지 못했습니다."}};
  const test=fn=>async()=>{if(!keep())return;$("sMsg").textContent="확인 중";try{$("sMsg").textContent=await fn()}catch(e){$("sMsg").textContent="실패: "+e.message}};
  $("sSave").onclick=()=>{if(keep())$("sMsg").textContent="저장했습니다."};
  $("sDrive").onclick=test(async()=>{if(!live||!user)throw new Error("먼저 Google 로그인을 해주세요.");await gisToken("");await folderId();$("sStat").textContent=driveText();return "드라이브 연결됨"});
  $("sAi").onclick=test(async()=>{await gem(`${G}/v1beta/models/${cfg("model","gemini-3.8-flash")}`);return "AI 키와 모델 확인됨"});
  $("sFb").onclick=setup;$("sClose").onclick=()=>$("set").close();$("set").showModal();
};
const isAudio=f=>f.type.startsWith("audio/")||/\.(m4a|mp3|wav|aac|ogg|flac|amr)$/i.test(f.name);
async function gem(url,opt={}){
  if(!String(url).startsWith(G+"/"))throw new Error("허용되지 않은 AI 주소입니다.");
  const r=await fetch(url,{...opt,headers:{"x-goog-api-key":getKey(),...opt.headers}});
  if(!r.ok)throw new Error("AI 오류 "+r.status);return r;
}
async function transcribe(blob,name){
  const type=/\.m4a$/i.test(name)?"audio/mp4":blob.type||"audio/mpeg";
  const start=await gem(G+"/upload/v1beta/files",{method:"POST",headers:{"X-Goog-Upload-Protocol":"resumable","X-Goog-Upload-Command":"start","X-Goog-Upload-Header-Content-Length":blob.size,"X-Goog-Upload-Header-Content-Type":type,"Content-Type":"application/json"},body:"{}"});
  let {file}=await (await gem(start.headers.get("x-goog-upload-url"),{method:"POST",headers:{"X-Goog-Upload-Offset":"0","X-Goog-Upload-Command":"upload, finalize"},body:blob})).json();
  try{
    for(let i=0;file.state==="PROCESSING"&&i<60;i++){await new Promise(r=>setTimeout(r,2000));file=await (await gem(`${G}/v1beta/${file.name}`)).json()}
    const res=await (await gem(`${G}/v1beta/models/${cfg("model","gemini-3.8-flash")}:generateContent`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({contents:[{parts:[{file_data:{mime_type:type,file_uri:file.uri}},{text:'이 녹음을 한국어로 처리해 JSON {"transcript":"","summary":""} 으로만 답하세요. transcript는 화자를 구분한 전사문입니다. summary는 핵심 내용과 후속 조치를 5줄 이내로 씁니다. 들리지 않는 부분은 [불명확]으로 표시하고 추측하지 마세요.'}]}],generationConfig:{responseMimeType:"application/json"}})})).json();
    const out=JSON.parse(res.candidates[0].content.parts.map(p=>p.text||"").join(""));
    return {name,summary:out.summary,transcript:out.transcript};
  }finally{gem(`${G}/v1beta/${file.name}`,{method:"DELETE"}).catch(()=>{})}
}
async function process(memo,blobs){
  const say=t=>$(kindOf(memo)==="etc"?"emState":"aiState").textContent=t;
  memo={...memo,ai:[...(memo.ai||[])],pending:[...memo.pending]};
  try{
    for(const name of [...memo.pending]){
      say(`전사·요약 중: ${name}`);
      const f=memo.files.find(x=>x.name===name);
      const blob=blobs?.get(name)||await (await api(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(f.id)}?alt=media`)).blob();
      const a=await transcribe(blob,name);
      if(live){await driveEnsure();await upload(new File([`[요약]\n${a.summary}\n\n[전사문]\n${a.transcript}`],name+"_전사요약.txt",{type:"text/plain"}),await folderId()).catch(e=>alert("요약 파일의 드라이브 저장 실패: "+e.message))}
      memo.ai.push({...a,at:stamp()});memo.pending=memo.pending.filter(n=>n!==name);await put("memos",{...memo});
    }
    say("전사·요약을 저장했습니다.");
  }catch(e){say("전사하지 못했습니다("+e.message+"). 저장된 메모에서 다시 시도할 수 있습니다.")}
}
for(const [p,kind] of [["m","sv"],["em","etc"]])run(p+"Save",async()=>{
  const list=[...$(p+"File").files],text=$(p+"Text").value.trim();if(!text&&!list.length)return;
  const no=data.cases.find(c=>c.id===$(p+"Case").value)?.no,tag=no?`[${no}] `:"";
  let files=list.map(f=>({name:tag+f.name,at:stamp()}));
  if(live&&list.length){await driveEnsure();const dir=await folderId();files=[];for(const f of list){f.title=tag+f.name;files.push({...await upload(f,dir),name:f.title,at:stamp()})}}
  const audio=list.filter(isAudio);
  const memo={id:uid(),kind,at:Date.now(),date:today(),caseId:$(p+"Case").value,text,files,ai:[],pending:audio.map(f=>tag+f.name)};
  await put("memos",memo);$(p+"Text").value=$(p+"File").value="";
  if(!audio.length)return alert("메모를 저장했습니다.");
  if(!getKey())return alert("메모는 저장했습니다. 전사하려면 'AI 키'를 입력한 뒤 저장된 메모에서 다시 시도하세요.");
  await process(memo,new Map(audio.map(f=>[tag+f.name,f])));
});
$("dFilter").onchange=render;
document.addEventListener("click",async e=>{
  const id=e.target.dataset.retry;if(!id)return;
  if(!getKey())return alert("먼저 'AI 키'를 입력하세요.");
  if(!live)return alert("체험 모드에서는 파일이 저장되지 않아 다시 첨부해야 합니다.");
  e.target.disabled=true;e.target.textContent="처리 중";
  await driveEnsure();
  await process(data.memos.find(m=>m.id===id));
});

const open=(t,title)=>{view=t;$("dlg").dataset.kind=t==="logs"?"log":memoKind;$("dTitle").textContent=title;$("dFilter").value="";render();$("dlg").showModal()};
for(const [id,k,t] of [["mView","sv","학교폭력 메모"],["emView","etc","기타 메모"]])$(id).onclick=()=>{memoKind=k;$("dFilter").dataset.kind=k;open("memos",t)};
document.addEventListener("click",async e=>{
  const o=e.target.dataset.open,d=e.target.closest("[data-del]")?.dataset.del;
  if(o)openCase(data.cases.find(x=>x.id===o));
  const card=e.target.closest(".cs[data-card]");
  if(card&&!e.target.closest("button,label,input"))openCase(data.cases.find(x=>x.id===card.dataset.card));
  const nx=e.target.dataset.next;
  if(nx){const c=data.cases.find(x=>x.id===nx),i=state(c).next;if(confirm(`${c.no}: '${names(c)[i]}' 완료 처리할까요?`))await put("cases",check(c,i,true));else e.target.checked=false}
  if(d){
    const [type,id]=d.split("|"),m=type==="memos"&&data.memos.find(x=>x.id===id);
    if(!confirm(type==="cases"?"사안을 삭제할까요?\n진행 기록과 기록 이력도 함께 삭제되며 되돌릴 수 없습니다. 증빙이 필요하면 먼저 '전체 기록 PDF 저장'을 하세요. (드라이브 파일은 남습니다)":"삭제할까요? (드라이브 파일은 남습니다)"))return;
    try{
      await del(type,id);if(type==="cases")$("cdlg").close();
      const c=m&&data.cases.find(x=>x.id===m.caseId);if(c)await put("cases",addLog(c,`메모 삭제 (${memoAt(m)} 저장, 첨부 ${(m.files||[]).length}개)`));
    }catch(e){alert("삭제하지 못했습니다: "+e.message)}
  }
});
document.addEventListener("change",e=>{const id=e.target.dataset.status;if(id)put("tasks",editTask(data.tasks.find(t=>t.id===id),{status:e.target.value})).catch(e=>alert("저장하지 못했습니다: "+e.message))});

$("dClose").onclick=()=>$("dlg").close();
if(!live){
  try{Object.assign(data,JSON.parse(sessionStorage.getItem("board")))}catch{}
  $("state").textContent=onFile?"체험 모드 (파일을 직접 열면 로그인할 수 없습니다)":"체험 모드 (이 탭에서만 임시 저장 · 실제 학생 정보 입력 금지)";
  $("login").onclick=()=>onFile?alert("이 파일을 Firebase Hosting이나 GitHub Pages에 올린 뒤 https 주소로 접속해야 로그인할 수 있습니다."):setup();
  render();
}else{
  const base="https://www.gstatic.com/firebasejs/10.14.1/firebase-";
  fb={...await import(base+"app.js"),...await import(base+"auth.js"),...await import(base+"firestore.js")};
  const app=fb.initializeApp(firebaseConfig);auth=fb.getAuth(app);db=fb.getFirestore(app);
  const ref=(t,id)=>fb.doc(db,"users",user.uid,t,id);
  put=(t,o)=>fb.setDoc(ref(t,o.id),{...o,savedAt:fb.serverTimestamp()}); // savedAt: 기기 시계와 무관한 서버 시각
  del=(t,id)=>fb.deleteDoc(ref(t,id));
  let stops=[];
  // 무입력 자동 로그아웃(분). 0이면 사용 안 함 (공용 PC라면 30 등으로 설정)
  const IDLE_MIN=0;let last=Date.now();
  ["pointerdown","keydown","touchstart","scroll"].forEach(ev=>addEventListener(ev,()=>{last=Date.now()},{passive:true,capture:true}));
  const idleCheck=()=>{if(IDLE_MIN&&user&&Date.now()-last>IDLE_MIN*60000){fb.signOut(auth);setTimeout(()=>alert(`${IDLE_MIN}분 동안 사용이 없어 자동 로그아웃했습니다.`),50)}};
  setInterval(idleCheck,30000);document.addEventListener("visibilitychange",()=>{if(!document.hidden)idleCheck()});
  $("drv").onclick=async()=>{try{await gisToken("")}catch(e){alert("드라이브 연결 실패: "+e.message)}};
  $("login").onclick=()=>user?fb.signOut(auth):signIn().catch(e=>{alert("로그인 실패 ("+e.code+")\n"+(HELP[e.code]||e.message));if(/api-key/.test(e.code))setup()});
  fb.onAuthStateChanged(auth,u=>{
    user=u;stops.forEach(s=>s());stops=[];loaded.clear();Object.keys(data).forEach(k=>data[k]=[]);
    $("state").textContent=u?u.email:"로그인 필요";
    if(u&&!token){try{const x=JSON.parse(sessionStorage.getItem(TK)||"null");if(x&&x.e>Date.now())setTok(x.t,x.e);else setTok("",0)}catch{setTok("",0)}}
    if(u&&!driveOn())setTimeout(autoRenew,800);$("login").textContent=u?"로그아웃":"Google 로그인";
    if(u)stops=Object.keys(data).map(k=>fb.onSnapshot(fb.collection(db,"users",u.uid,k),s=>{data[k]=s.docs.map(x=>x.data());loaded.add(k);render()},e=>alert("불러오기 실패: "+e.message)));
    else setTok("",0);
    document.dispatchEvent(new CustomEvent("memo-auth",{detail:u&&{fb,db,uid:u.uid}}));
    render();
  });
}

// 교육·업무 수정 창
const tdlg=document.body.appendChild(document.createElement("dialog"));
tdlg.id="tdlg";tdlg.style.width="min(420px,94vw)";
tdlg.innerHTML=`<h2 style="margin:0 0 12px">업무 수정</h2>
<label>업무명<input id="teName" style="display:block;width:100%;box-sizing:border-box;margin:4px 0 10px"></label>
<label>예정일<input type="date" id="teDate" style="display:block;width:100%;box-sizing:border-box;margin:4px 0 10px"></label>
<label>진행 현황<select id="teStatus" style="display:block;width:100%;margin:4px 0 14px"><option>예정</option><option>진행 중</option><option>완료</option></select></label>
<details id="teLog" style="margin-bottom:12px;max-height:40vh;overflow:auto"></details>
<div class="acts"><button id="teCancel">취소</button><button class="go" id="teSave">저장</button></div>`;
let teId=null;
document.addEventListener("click",e=>{
  const b=e.target.closest("[data-tedit]");if(!b||need())return;
  const t=data.tasks.find(x=>x.id===b.dataset.tedit);if(!t)return;
  teId=t.id;$("teName").value=t.name;$("teDate").value=t.date;$("teStatus").value=t.status;$("teLog").open=false;$("teLog").innerHTML=`<summary>기록 이력 (${t.log?.length||0}건)</summary>${logHtml(t)}`;tdlg.showModal();
});
$("teCancel").onclick=()=>tdlg.close();
run("teSave",async()=>{
  const name=$("teName").value.trim(),date=$("teDate").value,t=data.tasks.find(x=>x.id===teId);
  if(!name||!date)return alert("업무명과 예정일을 입력하세요.");
  if(!t){tdlg.close();return alert("이미 삭제된 업무입니다.")}
  await put("tasks",editTask(t,{name,date,status:$("teStatus").value}));tdlg.close();
});

// 전체 기록 PDF 저장. 라이브러리와 한글 글꼴은 버튼을 누를 때만 불러옴
let pdfReady;
const pdfLoad=()=>pdfReady??=(async()=>{
  const font=async n=>{const r=await fetch(n);if(!r.ok)throw new Error(`${n} 파일이 없습니다. app.js와 같은 위치에 올려 주세요.`);const b=await r.blob();return new Promise((ok,no)=>{const f=new FileReader();f.onload=()=>ok(f.result.split(",")[1]);f.onerror=no;f.readAsDataURL(b)})};
  const [R,B]=await Promise.all([font("NanumGothic.ttf"),font("NanumGothicBold.ttf")]);
  await new Promise((ok,no)=>{const t=document.createElement("script");t.src="pdfmake.min.js";t.onload=ok;t.onerror=()=>no(new Error("pdfmake.min.js 파일이 없습니다. app.js와 같은 위치에 올려 주세요."));document.head.appendChild(t)});
  return {"R.ttf":R,"B.ttf":B};
})().catch(e=>{pdfReady=null;throw e});
function pdfDoc(){
  const wall=window.workMemos?.().memos||[],works=wall.filter(m=>!m.del).sort((a,b)=>a.at-b.at),binned=wall.length-works.length;
  const made=stamp(),T=v=>String(v??"").replace(/\r/g,"")||"-",srv=x=>x.savedAt?.toDate?stamp(x.savedAt.toDate()):"-";
  const line={hLineWidth:()=>.5,vLineWidth:()=>.5,hLineColor:()=>"#9aa9a5",vLineColor:()=>"#9aa9a5",paddingTop:()=>3,paddingBottom:()=>3};
  const th=v=>({text:v,bold:true,fillColor:"#e9efed"}),h=v=>({text:v,style:"h3"});
  const grid=(widths,head,rows)=>({table:{headerRows:1,keepWithHeaderRows:1,widths,body:[head.map(th),...rows.map(r=>r.map(T))]},layout:line,margin:[0,0,0,6]});
  const info=rows=>({table:{widths:[95,"*"],body:rows.map(([k,v])=>[th(k),T(v)])},layout:line,margin:[0,0,0,6]});
  const logs=x=>x.log?.length?grid([105,"*"],["기록 시각","변경 내용"],x.log.map(l=>[l.t,l.a])):{text:"이력 없음 (이력 기능 추가 이전 기록)",style:"mute"};
  const memo=(x,i)=>[
    {text:`메모 ${i+1} · 저장 ${memoAt(x)}${x.who?" · "+x.who:""}`,bold:true,margin:[0,4,0,2]},{text:T(x.text),margin:[0,0,0,3]},
    ...(x.files||[]).map(f=>({text:[`첨부: ${f.name}${f.at?` (첨부 ${f.at})`:""}`,...(okLink(f.webViewLink)?["\n",{text:f.webViewLink,link:f.webViewLink,color:"#1f4e79"}]:[])],margin:[8,0,0,2]})),
    ...(x.ai||[]).map(a=>({stack:[{text:`녹음 요약 (AI 작성): ${a.name}${a.at?` · ${a.at}`:""}`,bold:true},T(a.summary),{text:"전사문 (AI 작성)",bold:true,margin:[0,3,0,0]},T(a.transcript)],margin:[8,2,0,4]})),
    ...(x.pending?.length?[{text:"전사 대기: "+x.pending.join(", "),style:"mute"}]:[])];
  const byAt=(a,b)=>(a.at||0)-(b.at||0)||(a.date||"").localeCompare(b.date||"");
  const kase=(c,i)=>{
    const {all,list,pr,n,next}=state(c),etc=kindOf(c)==="etc",F=CASE_F(c),nm=names(c),ms=data.memos.filter(m=>m.caseId===c.id).sort(byAt);
    return [{text:`${i+1}. ${c.no}`,style:"h2",...(i?{pageBreak:"before"}:{})},
      info([[F.no,c.no],[F.at,show(c.at)],[F.victim,c.victim],...(etc?[]:[[F.offender,c.offender]]),[F.summary,c.summary],[F.report,c.report],["진행 상황",`${next===undefined?"완료":"진행 중"} (${n}/${list.length})${c.self?" · 학교장 자체해결 사안":""}`],["최종 저장(서버)",srv(c)]]),
      h("진행 단계"),grid([20,120,86,98,"*"],["번호","단계","완료 일시","체크한 시각","기록 내용"],all.map(k=>{const x=pr[k]||{};return [k+1,nm[k],isOn(x)?show(x.at||x.date||(x.na?"해당 없음":"")):"미완료",x.rec,(x.note||"")+(x.noteAt?`\n(기록 저장 ${x.noteAt})`:"")]})),
      ...(c.history?.length?[h("이전 진행 기록"),grid([105,"*"],["일시","내용"],c.history.map(v=>[show(v.date),v.note]))]:[]),
      h("기록 이력"),logs(c),h(`사안 메모 (${ms.length}건)`),...(ms.length?ms.flatMap(memo):[{text:"없음",style:"mute"}])];
  };
  const of=k=>data.cases.filter(c=>kindOf(c)===k).sort((a,b)=>(a.at||"").localeCompare(b.at||""));
  const sv=of("sv"),et=of("etc"),ids=new Set(data.cases.map(c=>c.id)),free=data.memos.filter(m=>!ids.has(m.caseId)).sort(byAt),tasks=[...data.tasks].sort((a,b)=>(a.date||"").localeCompare(b.date||""));
  const part=(t,body)=>[{text:t,style:"h1",pageBreak:"before"},...(body.length?body:[{text:"기록이 없습니다.",style:"mute"}])];
  return {pageSize:"A4",pageMargins:[40,44,40,44],info:{title:"생활상담부장 업무 보드 전체 기록"},
    defaultStyle:{font:"Nanum",fontSize:9,lineHeight:1.25},
    styles:{h1:{fontSize:16,bold:true,margin:[0,0,0,8]},h2:{fontSize:13,bold:true,margin:[0,0,0,6]},h3:{fontSize:10.5,bold:true,margin:[0,6,0,3]},mute:{color:"#5d706b"}},
    footer:(p,n)=>({columns:[{text:`출력 ${made} · 학생 개인정보 포함, 취급 주의`,color:"#5d706b"},{text:`${p} / ${n}`,alignment:"right"}],margin:[40,14,40,0],fontSize:8}),
    content:[{text:"생활상담부장 업무 보드 전체 기록",fontSize:20,bold:true,margin:[0,0,0,12]},
      info([["출력 일시",made],["출력 계정",user?.email||"체험 모드"],["학교폭력 사안",sv.length+"건"],["기타 사안",et.length+"건"],["메모",`${data.memos.length}건 (사안 미지정 ${free.length}건 포함)`],["교육·업무",tasks.length+"건"],["업무 메모",`${works.length}건${binned?` (휴지통 ${binned}건 제외)`:""}`]]),
      {text:"· 완료 일시는 사용자가 고칠 수 있는 값이며, 고친 내용은 기록 이력에 남습니다.\n· 체크한 시각, 기록 저장 시각, 기록 이력은 저장할 때 기기 시계로 자동 기록됩니다. 최종 저장(서버)은 서버 시각입니다.\n· '-'는 값이 없거나 시각 기록 기능을 추가하기 전에 작성된 항목입니다.\n· 업무 메모 이력에는 편집 시각과 글자 수가 남으며, 수정 전 본문은 남지 않습니다.\n· 휴지통에 있는 업무 메모와 삭제된 기록은 포함되지 않습니다.",style:"mute"},
      ...part("1. 학교폭력 사안",sv.flatMap(kase)),...part("2. 기타 사안",et.flatMap(kase)),...part("3. 사안 미지정 메모",free.flatMap(memo)),
      ...part("4. 교육·업무",tasks.flatMap((t,i)=>[{text:`${i+1}. ${t.name}`,style:"h2",margin:[0,8,0,4]},info([["예정일",t.date],["진행 현황",t.status],...(t.doneAt?[["완료 처리 시각",t.doneAt]]:[]),["최종 저장(서버)",srv(t)]]),logs(t)])),
      ...part("5. 업무 메모",works.flatMap((m,i)=>[{text:`${i+1}. ${m.title||"제목 없음"}`,style:"h2",margin:[0,10,0,4]},info([["작성",m.madeText],["최종 수정",stamp(m.at)],["최종 저장(서버)",srv(m)]]),{text:T(m.text),margin:[0,0,0,6]},logs(m)]))]};
}
$("pdfAll").onclick=async()=>{
  if(need())return;
  if(live&&(Object.keys(data).some(k=>!loaded.has(k))||!window.workMemos?.().ready))return alert("기록을 아직 불러오는 중입니다. 잠시 후 다시 눌러 주세요.");
  const b=$("pdfAll"),was=b.textContent;b.disabled=true;b.textContent="PDF 만드는 중";
  try{
    const vfs=await pdfLoad(),f={normal:"R.ttf",bold:"B.ttf",italics:"R.ttf",bolditalics:"B.ttf"};
    const blob=await new Promise((ok,no)=>{try{window.pdfMake.createPdf(pdfDoc(),null,{Nanum:f},vfs).getBlob(ok)}catch(e){no(e)}});
    const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=`업무보드_전체기록_${stamp().slice(0,16).replace(/[-:]/g,"").replace(" ","_")}.pdf`;
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  }catch(e){alert("PDF를 만들지 못했습니다: "+e.message)}
  b.disabled=false;b.textContent=was;
};
