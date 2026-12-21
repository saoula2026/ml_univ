import {useEffect, useState, type FormEvent} from "react";

type Profile = {n_samples:number; n_features:number; missing_rate:number; duplicate_rows:number; warnings:string[]};
type Job = {job_id:string; filename:string; status:string; models:string[]; eligible_models:string[]; progress:{completed:number;total:number}; error:string|null; profile:Profile};
type RecordRow = {experiment_id:string;rank:number|null; model:{label:string};status:string;primary_score?:number;cv_primary?:{mean:number;std:number};metrics_holdout?:{r2?:number;mae?:number};error?:string;tied_with_best?:boolean};
type Results = {records:RecordRow[];dataset:{fingerprint:string}};
async function request<T>(path:string, init?:RequestInit):Promise<T> {
  const res = await fetch(path,init); const body = await res.json();
  if(!res.ok) throw new Error(typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail));
  return body;
}
const number = (v:number|undefined) => v == null ? "—" : v.toFixed(4);
export default function App(){
  const [job,setJob]=useState<Job|null>(null),[results,setResults]=useState<Results|null>(null);
  const [plots,setPlots]=useState<{name:string;url:string}[]>([]),[task,setTask]=useState("regression");
  const [error,setError]=useState(""),[busy,setBusy]=useState(false);
  useEffect(()=>{
    if(!job || !["running","queued"].includes(job.status)) return;
    let ignore=false;
    const timer=setInterval(()=>{request<Job>(`/api/jobs/${job.job_id}`).then(j=>{if(!ignore) setJob(j)}).catch(e=>{if(!ignore)setError(e.message)})},1000);
    return ()=>{ignore=true;clearInterval(timer)};
  },[job?.job_id,job?.status]);
  useEffect(()=>{
    if(job?.status!=="succeeded")return;
    let ignore=false;
    Promise.all([request<Results>(`/api/jobs/${job.job_id}/results`),request<{plots:{name:string;url:string}[]}>(`/api/jobs/${job.job_id}/plots`)]).then(([r,p])=>{if(!ignore){setResults(r);setPlots(p.plots)}}).catch(e=>{if(!ignore)setError(e.message)});
    return ()=>{ignore=true};
  },[job?.job_id,job?.status]);
  async function upload(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setError("");setBusy(true);setResults(null);setPlots([]);setJob(null);
    const form=e.currentTarget;const data=new FormData(form);
    if(task==="clustering")data.delete("target");
    try {const created=await request<Job>("/api/jobs",{method:"POST",body:data});setJob(created);form.reset();setTask("regression")} catch(e){setError((e as Error).message)} finally{setBusy(false)}
  }
  async function start(){if(!job)return;setBusy(true);setError("");try{setJob(await request<Job>(`/api/jobs/${job.job_id}/start`,{method:"POST"}))}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
  const stage=results?3:job?.status==="ready"?1:job?2:0;
  return <div className="workspace"><aside><a className="brand" href="/">m<span>l.</span></a><p className="tiny">RESEARCH WORKSPACE</p><h2>Algorithm<br/>Selector</h2><nav>{["Dataset","Profile review","Experiment","Results & evidence"].map((s,i)=><div key={s} className={stage===i?"active":""}><span>0{i+1}</span>{s}</div>)}</nav><div className="aside-bottom">MASTER 1 · AI<br/><small>Stage A / Governed benchmarking<br/>Not a trained meta-selector</small></div></aside>
    <main><header><span>Machine learning / Experiments</span><span className="badge">LOCAL RESEARCH TOOL</span></header><section className="intro"><p className="tiny">FROM DATA TO A DEFENSIBLE SHORTLIST</p><h1>Let the evidence<br/>choose the candidate.</h1><p>Profile your dataset. Compare course algorithms with leakage-safe pipelines.<br/>Keep the protocol, uncertainty, and limitations alongside every result.</p></section>
    {error&&<div role="alert" className="error">{error}</div>}
    <div className="columns"><section className="panel"><div className="section-title"><span>01</span><h2>Dataset & protocol</h2></div><form onSubmit={upload}><label className="upload">Choose a CSV dataset<input name="file" type="file" accept=".csv,text/csv" required/><small>UTF-8 · numeric features · up to 10 MB</small></label><div className="fields"><label>Learning task<select name="task" value={task} onChange={e=>setTask(e.target.value)}><option value="regression">Regression</option><option value="classification">Classification</option><option value="clustering">Clustering</option></select></label>{task!=="clustering"&&<label>Target column<input name="target" placeholder="e.g. target" required/></label>}</div><label>Exclude columns <small>(comma separated)</small><input name="exclude_columns" placeholder="e.g. patient_id"/></label><label>Model keys <small>(optional; blank = eligible course models)</small><input name="models" placeholder="e.g. multiple_linear,ridge,lasso"/></label><button disabled={busy}>{busy?"Working…":"Upload & inspect dataset →"}</button></form></section><section className="panel protocol"><p className="tiny">FIXED EVALUATION CONTRACT</p><h2>Fair comparisons.<br/>No hidden shortcuts.</h2><ul><li>80% training / 20% locked holdout</li><li>5-fold CV on training data only</li><li>Imputation and scaling inside pipelines</li><li>Supervised ranking uses mean CV score</li><li>Clustering: internal silhouette, no holdout claim</li></ul><p className="muted">Regression: RMSE ↓ · Classification: macro F1 ↑<br/>Clustering: silhouette ↑ (in-sample evidence).</p><small>Errors, duplicate rows and empty features are explicitly validated. Categorical features are currently rejected. Classification labels must be integers. Polynomial candidates are limited to 30 features; clustering to 2,000 rows.</small></section></div>
    {job&&<section className="panel job" aria-live="polite"><div className="section-title"><span>02</span><h2>{job.filename}</h2><b className="badge">{job.status}</b></div><div className="stats"><div><strong>{job.profile.n_samples}</strong>rows</div><div><strong>{job.profile.n_features}</strong>features</div><div><strong>{(job.profile.missing_rate*100).toFixed(2)}%</strong>missing</div><div><strong>{job.profile.duplicate_rows}</strong>duplicate rows</div></div>{job.profile.warnings.map(w=><p key={w} className="warning">{w}</p>)}<details><summary>Candidate models & profile details</summary><p>{job.eligible_models?.join(" · ")}</p><small>Selected for this run:</small><p>{job.models.join(" · ")}</p><pre>{JSON.stringify(job.profile,null,2)}</pre></details>{job.status==="ready"&&<button onClick={start} disabled={busy}>Accept profile & start benchmark →</button>}{["running","queued"].includes(job.status)&&<><progress max={job.progress.total||1} value={job.progress.completed}/><p>{job.progress.completed} / {job.progress.total} models complete. Keep this page open or retain job ID: {job.job_id}</p></>}{job.error&&<p role="alert" className="error">{job.error}</p>}</section>}
    {results&&<section className="panel"><div className="section-title"><span>03</span><h2>Results & evidence</h2><a href={`/api/jobs/${job!.job_id}/report`}>↓ Markdown report</a></div><p>Ranked by training CV; holdout metrics are reported separately. Ties within the engine tolerance are flagged.</p><div className="table-wrap"><table><thead><tr><th>Rank</th><th>Algorithm</th><th>CV mean ± std</th><th>{task==="clustering"?"Internal silhouette":"Holdout primary"}</th><th>Status</th></tr></thead><tbody>{[...results.records].sort((a,b)=>(a.rank??999)-(b.rank??999)).map(r=><tr key={r.experiment_id}><td>{r.rank??"—"}</td><td>{r.model.label}{r.tied_with_best&&<small> · near-tie</small>}</td><td>{r.cv_primary?`${number(r.cv_primary.mean)} ± ${number(r.cv_primary.std)}`:"N/A · clustering"}</td><td>{number(r.primary_score)}</td><td title={r.error}>{r.status}</td></tr>)}</tbody></table></div><div className="plot-grid">{plots.map(p=><figure key={p.url}><img src={p.url} alt={p.name.replace(".png","")+" plot computed from uploaded data"}/></figure>)}</div><details><summary>Reproducibility record / JSON</summary><pre>{JSON.stringify(results,null,2)}</pre></details><p className="muted">Dataset fingerprint: {results.dataset.fingerprint}</p></section>}
    <footer>SAOULA YOUCEF ABDERRAZAK · Master 1 Artificial Intelligence · Tissemsilt</footer></main></div>;
}
