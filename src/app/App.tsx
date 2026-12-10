import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, Check, ChevronRight, Clock, Coffee, Footprints, Heart, House, Phone, ShieldPlus, Sun, UserRound, UsersRound, Utensils, Volume2, Pill, GlassWater } from './icons';
import { family, routine, reassurance } from './day';
import './mi-dia.css';

const tabs = [{ label: 'Mi Día', icon: House }, { label: 'Mi Gente', icon: UsersRound }, { label: 'Ayuda SOS', icon: ShieldPlus }];
const pictures = { coffee: Coffee, park: Footprints, food: Utensils, phone: Phone };
const stepIcons = [Coffee, Utensils, GlassWater, Pill];
function Photo({ photo, icon: Icon, label }: { photo: string; icon: typeof Coffee; label: string }) {
  const [failed, fail] = useState(false);
  return <div className={`photo ${photo}`} role="img" aria-label={label}>{photo && !failed ? <img src="/mi-dia.webp" alt="" onError={() => fail(true)} /> : <Icon size={76} strokeWidth={1.35} />}</div>;
}
export default function App() {
  const [tab, setTab] = useState(0);
  const [step, setStep] = useState<number | null>(null);
  const [now, setNow] = useState(new Date());
  const [done, setDone] = useState<Record<string, number[]>>({});
  const [pending, setPending] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const heading = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const date = now.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  const dateLabel = date[0].toUpperCase() + date.slice(1);
  const time = now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const completed = done[now.toDateString()] ?? [];
  const active = routine.reduce((last, item, i) => item.time <= time ? i : last, 0);
  const task = routine[0];
  const steps = task.steps!;
  const carmen = family[0];
  useEffect(() => { document.documentElement.lang = 'es'; document.title = 'Mi Día'; const timer = window.setInterval(() => setNow(new Date()), 1000); return () => clearInterval(timer); }, []);
  useEffect(() => { if (pending !== null) dialog.current?.showModal(); else dialog.current?.close(); }, [pending]);
  function go(next: number, nextStep: number | null = null) {
    window.speechSynthesis?.cancel();
    setNotice(''); setTab(next); setStep(nextStep);
    window.scrollTo(0, 0); heading.current?.focus({ preventScroll: true });
  }
  function listen() {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) { setNotice('Este dispositivo no puede leer en voz alta.'); return; }
    const text = step !== null ? `${task.title}. Paso ${step + 1} de ${steps.length}. ${steps[step]}` : tab === 1 ? `Mi Gente. ${family.map(p => `${p.name}, ${p.role}. ${p.note}`).join('. ')}` : tab === 2 ? `${reassurance} Emergencia médica: llama al ciento doce.` : `¡Hola, María! ${dateLabel}. Son las ${time}. ${routine.map((r, i) => `${i === active && !completed.includes(i) ? 'Toca hacer esto ahora. ' : ''}${r.time}. ${r.title}. ${completed.includes(i) ? 'Hecha.' : r.note}`).join('. ')}`;
    window.speechSynthesis.cancel();
    const speech = new SpeechSynthesisUtterance(text); speech.lang = 'es-ES'; speech.rate = .88;
    speech.onerror = e => { if (!['canceled', 'interrupted'].includes(e.error)) setNotice('No se ha podido leer en voz alta.'); };
    window.speechSynthesis.speak(speech);
  }
  function call(person: typeof carmen, sos = false) {
    const label = sos ? `Llamar a ${person.name} ahora` : `Llamar a ${person.name}`;
    return person.phone ? <a className="btn green call" href={`tel:${person.phone}`}><Phone size={20}/>{label}</a> : <button className="btn green call" onClick={() => setNotice(`Aún no está guardado el número de ${person.name}.`)}><Phone size={20}/>{label}</button>;
  }
  return <>
    <header><div className="header-inner"><div className="brand"><span><Sun size={24}/></span> Mi Día</div><button className="btn light" onClick={listen}><Volume2 size={21}/> Escuchar</button></div></header>
    <main ref={heading} tabIndex={-1}>
      {notice && <p className="notice" role="status">{notice}</p>}
      {step !== null ? <>
        <section className="intro"><p className="eyebrow">PASO A PASO</p><h1>{task.title}</h1><p>Paso {step + 1} de {steps.length}</p></section>
        <article className="card guide"><Photo key={step} photo={step === 0 ? 'breakfast' : ''} icon={stepIcons[step]} label={steps[step]}/><div className="body"><h2>{steps[step]}</h2><div className="actions"><button className="btn light" onClick={() => go(0, step > 0 ? step - 1 : null)}><ArrowLeft size={20}/> Atrás</button><button className="btn green" onClick={() => step === steps.length - 1 ? setPending(0) : go(0, step + 1)}>{step === steps.length - 1 ? 'Hecho' : 'Siguiente'}<ArrowRight size={20}/></button></div></div></article>
      </> : tab === 0 ? <>
        <section className="welcome"><div><div className="eyebrow"><Sun size={17}/> TU RUTINA DE HOY</div><h1>¡Hola, María!</h1><p><CalendarDays size={20}/> {dateLabel}</p></div><div className="clock"><Clock size={23}/><time>{time}</time></div></section>
        <h2 className="section-title">Mis actividades de hoy</h2>
        <div className="routine">{routine.map((item, i) => { const current = active === i && !completed.includes(i); const checked = completed.includes(i); const Icon = pictures[item.icon as keyof typeof pictures]; return <article key={item.time} className={`card activity ${current ? 'current' : ''}`}>
          {current && <div className="ribbon"><Sun size={19}/> TOCA HACER ESTO AHORA</div>}
          <div className="activity-inner"><Photo photo={item.photo} icon={Icon} label={item.title}/><div className="body"><div className="badge"><Clock size={15}/> {item.time}</div><h3><Icon size={23}/> {item.title}</h3><p>{item.note}</p><div className="actions">{checked ? <span className="badge checked"><Check size={19}/> Hecha</span> : <button className="btn green" onClick={() => setPending(i)}><Check size={20}/> Marcar como hecha</button>}{item.steps && <button className="btn light" onClick={() => go(0, 0)}>Ver pasos <ChevronRight size={20}/></button>}</div></div></div>
        </article>; })}</div>
      </> : tab === 1 ? <>
        <section className="intro"><p className="eyebrow"><Heart size={18}/> TU FAMILIA</p><h1>Mi Gente</h1><p>Llama a quien tú quieras.</p></section>
        <div className="family">{family.map(person => <article className="card person" key={person.name}><Photo photo={person.photo} icon={UserRound} label={person.name}/><div className="body"><span className="badge">{person.role.toUpperCase()}</span><h2>{person.name}</h2><p>{person.note}</p>{call(person)}</div></article>)}</div>
      </> : <>
        <section className="intro sos"><p className="eyebrow"><ShieldPlus size={20}/> AYUDA SOS</p><h1>Estás en casa, María</h1><p>{reassurance}</p></section>
        <article className="card activity sos-card"><div className="activity-inner"><Photo photo={carmen.photo} icon={UserRound} label={carmen.name}/><div className="body"><span className="badge">TU HIJA</span><h2>Carmen</h2>{call(carmen, true)}</div></div></article>
        <a className="btn emergency" href="tel:112"><Phone size={20}/> ¿Emergencia médica? Llamar al 112</a>
      </>}
    </main>
    <nav aria-label="Navegación principal"><div>{tabs.map(({label, icon: Icon}, i) => <button key={label} aria-current={tab === i ? 'page' : undefined} onClick={() => go(i)}><Icon size={23}/>{label}</button>)}</div></nav>
    <dialog ref={dialog} aria-labelledby="confirm-title" onCancel={() => setPending(null)}><h2 id="confirm-title">¿Ya has terminado?</h2><p>{pending !== null && routine[pending].title}</p><div className="actions"><button autoFocus className="btn light" onClick={() => setPending(null)}>Ahora no</button><button className="btn green" onClick={() => { if (pending !== null) setDone({ ...done, [now.toDateString()]: [...new Set([...completed, pending])] }); setPending(null); if (step !== null) go(0); }}><Check size={20}/> Hecho</button></div></dialog>
  </>;
}
