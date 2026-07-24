/* MicroLocation.jsx — location panel: the yellow site-outline device over a
   muted map field, paired with a transport/connectivity list. */
function MicroLocation({ heading, connections }) {
  return (
    <section id="location" style={s.section}>
      <div style={s.inner}>
        <div style={s.map}>
          <img src="../../assets/savills-site-outline.svg" style={s.outline} alt="Development site outline" />
          <span style={s.pin}>Development Site</span>
        </div>
        <div style={s.side}>
          <div style={s.eyebrow}>Location</div>
          <h2 style={s.h2}>{heading}</h2>
          <ul style={s.list}>
            {connections.map((c, i) => (
              <li key={i} style={s.item}>
                <span style={s.dur}>{c.time}</span>
                <span style={s.place}>{c.place}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
const s = {
  section: { background:'#fff', padding:'64px 40px' },
  inner:   { display:'grid', gridTemplateColumns:'1.4fr 1fr', gap:40, maxWidth:1120, margin:'0 auto', alignItems:'stretch' },
  map:     { position:'relative', minHeight:340, background:'linear-gradient(135deg,#c7cabb,#9aa08c)', display:'flex', alignItems:'center', justifyContent:'center', overflow:'hidden' },
  outline: { width:'62%' },
  pin:     { position:'absolute', top:18, left:18, background:'#FFDF00', color:'#25273A', fontFamily:"'Gotham','Montserrat',sans-serif", fontSize:11, fontWeight:700, letterSpacing:'.1em', textTransform:'uppercase', padding:'4px 9px' },
  side:    { display:'flex', flexDirection:'column', justifyContent:'center' },
  eyebrow: { fontFamily:"'Gotham','Montserrat',sans-serif", fontSize:12, fontWeight:500, letterSpacing:'.16em', textTransform:'uppercase', color:'#6A769F' },
  h2:      { fontFamily:"'Gotham','Montserrat',sans-serif", fontSize:30, fontWeight:700, letterSpacing:'-.015em', margin:'6px 0 20px', color:'#25273A' },
  list:    { listStyle:'none', margin:0, padding:0 },
  item:    { display:'flex', alignItems:'baseline', gap:16, padding:'11px 0', borderBottom:'1px solid #E6E8EC', fontFamily:"'Gotham','Montserrat',sans-serif" },
  dur:     { fontWeight:700, fontSize:15, color:'#CE181E', minWidth:64, fontVariantNumeric:'tabular-nums' },
  place:   { fontSize:14, color:'#25273A' },
};
window.MicroLocation = MicroLocation;
