import { useEffect, useRef } from 'react';

interface ToastProps {
  msg: string | null;
  onDone: () => void;
}

export default function Toast(props: ToastProps) {
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (!props.msg) return;
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => props.onDone(), 2000);
    return () => { if (timer.current) window.clearTimeout(timer.current); };
  }, [props.msg, props.onDone]);

  return <div className={`toast${props.msg ? '' : ' hidden'}`}>{props.msg}</div>;
}
