import {useEffect} from "react";

export type Notice = {id:number; message:string} | null;

export function Feedback({notice, onDismiss, onRetry, retryLabel}: {
  notice: Notice; onDismiss:()=>void; onRetry?:()=>void; retryLabel:string;
}) {
  useEffect(()=>{
    if(!notice)return;
    const timer=window.setTimeout(onDismiss,6500);
    return ()=>window.clearTimeout(timer);
  },[notice?.id]);
  if(!notice)return null;
  return <div className="toast" role="status" aria-live="polite" key={notice.id}>
    <span>{notice.message}</span>{onRetry&&<button type="button" onClick={onRetry}>{retryLabel}</button>}
    <button type="button" className="toast-close" aria-label="Dismiss" onClick={onDismiss}>×</button>
  </div>;
}

export function FieldError({id,message}:{id:string;message?:string}) {
  return message?<p className="field-error" id={id} role="alert">{message}</p>:null;
}
