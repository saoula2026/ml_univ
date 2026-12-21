import {useEffect, useState} from "react";
import "./styles.css";
import {Lesson,lessons} from "./Lessons";

const text = {
  en:{title:"From data to a defensible decision.",sub:"A governed experiment, not a universal algorithm oracle.",chapter:"THE EXPERIMENTAL WORKFLOW",note:"Protocol illustration · not measured results. Training-only rules apply after the split, not to schema inspection.",rule:"Rules suggest. CV selects. Holdout confirms.",body:"Inspect the table, make assumptions explicit, then separate model selection from final confirmation.",steps:["Inspect CSV","Review assumptions","Compare training CV","Confirm winner"],detail:["Schema · missingness · target","Task · exclusions · confidence","Fold-local transformations","One protected holdout evaluation"]},
  ar:{title:"من البيانات إلى قرار يمكن تبريره.",sub:"تجربة منضبطة، لا وصفة عامة لاختيار كل خوارزمية.",chapter:"سير عمل التجربة",note:"رسم للبروتوكول · ليس نتائج مقاسة. قيد التدريب يبدأ بعد التقسيم، ولا يشمل مجرد فحص الأعمدة.",rule:"القواعد تقترح. CV يختار. Holdout يؤكد.",body:"افحص الجدول، وضّح الافتراضات، ثم افصل اختيار النموذج عن تأكيد أدائه النهائي.",steps:["فحص CSV","مراجعة الافتراضات","مقارنة CV للتدريب","تأكيد الفائز"],detail:["الأعمدة · القيم المفقودة · الهدف","المهمة · الاستبعاد · الثقة","تحويلات داخل طيات التدريب","تقييم واحد على Holdout محمي"]}
};

function Workflow({ar}:{ar:boolean}){
  const c=text[ar?"ar":"en"];
  return <div className="workflow-visual"><div className="flow-track">{c.steps.map((s,i)=><div className={`flow-node node-${i}`} key={s}><span className="node-index">0{i+1}</span><strong>{s}</strong><p>{c.detail[i]}</p>{i<3&&<span className="flow-arrow" aria-hidden="true">{ar?"←":"→"}</span>}</div>)}</div><div className="workflow-lanes"><div className="training-lane"><span>TRAINING EVIDENCE</span><strong>{ar?"ملاءمة التحويلات + ضبط المعلمات + ترتيب CV":"Fit transformations + tune parameters + rank by CV"}</strong></div><div className="holdout-lane"><span>FINAL CONFIRMATION</span><strong>{ar?"الفائز فقط":"Winner only"}</strong></div></div><p className="diagram-caption">{c.note}</p></div>;
}

export default function App(){
  const [ar,setAr]=useState(true),[dark,setDark]=useState(false),[index,setIndex]=useState(0),[full,setFull]=useState(false);
  const count=lessons.length+1,c=text[ar?"ar":"en"];
  useEffect(()=>{
    function key(e:KeyboardEvent){if((e.target as HTMLElement).matches("input,select,textarea,button"))return;if(e.key==="ArrowRight"){e.preventDefault();setIndex(i=>Math.min(count-1,i+1))}if(e.key==="ArrowLeft"){e.preventDefault();setIndex(i=>Math.max(0,i-1))}}
    function change(){setFull(!!document.fullscreenElement)}
    window.addEventListener("keydown",key);document.addEventListener("fullscreenchange",change);
    return()=>{window.removeEventListener("keydown",key);document.removeEventListener("fullscreenchange",change)};
  },[count]);
  async function fullscreen(){try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{setFull(false)}}
  const lesson=index>0?lessons[index-1]:null;
  return <div className="deck" dir={ar?"rtl":"ltr"} lang={ar?"ar":"en"} data-theme={dark?"dark":"light"}><header className="deck-top"><a className="deck-brand" href="/" dir="ltr">ml<span> / </span>selector</a><span className="deck-context">{ar?"عرض منهجي · تعلم آلي":"METHODS DECK · MACHINE LEARNING"}</span><div className="deck-controls"><button onClick={()=>setAr(false)} aria-pressed={!ar}>EN</button><button onClick={()=>setAr(true)} aria-pressed={ar}>AR</button><button aria-label="Toggle theme" onClick={()=>setDark(!dark)}>{dark?(ar?"فاتح":"Light"):(ar?"داكن":"Dark")}</button><button aria-label="Toggle fullscreen" onClick={fullscreen}>{full?"↙":"⛶"}</button></div></header><main className="slide"><div className="slide-heading"><p className="eyebrow">{String(index+1).padStart(2,"0")} / {lesson?(ar?lesson[1]:lesson[0]):c.chapter}</p>{lesson?<><h1>{ar?lesson[1]:lesson[0]}</h1><p className="slide-lede">{ar?lesson[3]:lesson[2]}</p></>:<><h1>{c.title}</h1><p className="slide-lede">{c.sub}</p></>}</div>{lesson?<Lesson index={index} ar={ar}/>:<><Workflow ar={ar}/><div className="takeaway"><span>{ar?"الفكرة الأساسية":"THE KEY IDEA"}</span><strong>{c.rule}</strong><p>{c.body}</p></div></>}</main><footer className="deck-footer"><div className="slide-navigation"><button aria-label="Previous slide" disabled={index===0} onClick={()=>setIndex(i=>i-1)}>←</button><span dir="ltr">{String(index+1).padStart(2,"0")} / {String(count).padStart(2,"0")}</span><button aria-label="Next slide" disabled={index===count-1} onClick={()=>setIndex(i=>i+1)}>→</button></div><p>{ar?"مشروع جامعي · قواعد شفافة · لا محدد متعلّم":"UNIVERSITY PROJECT · TRANSPARENT RULES · NO LEARNED SELECTOR"}</p><span className="keyboard-hint">← → {ar?"للتنقل":"to navigate"}</span></footer></div>;
}
