/* MicroContact.jsx — navy footer with adviser cards, CTA and the disclaimer. */
function MicroContact({ advisers, disclaimer }) {
  return (
    <footer id="contact" style={s.foot}>
      <div style={s.inner}>
        <div style={s.eyebrow}>Speak to the team</div>
        <h2 style={s.h2}>Arrange a viewing</h2>
        <div style={s.grid}>
          {advisers.map((a, i) => (
            <div key={i} style={s.card}>
              <div style={s.bar} />
              <div style={s.name}>{a.name}</div>
              <div style={s.role}>{a.role}</div>
              <div style={s.ph}>{a.phone}</div>
              <div style={s.email}>{a.email}</div>
            </div>
          ))}
        </div>
        <div style={s.bottom}>
          <img src="../../assets/savills-logo.svg" style={s.logo} alt="Savills" />
          <p style={s.fine}>{disclaimer}</p>
        </div>
      </div>
    </footer>
  );
}
const s = {
  foot:    { background:'#25273A', color:'#fff', padding:'64px 40px 40px', fontFamily:"'Gotham','Montserrat',sans-serif" },
  inner:   { maxWidth:1120, margin:'0 auto' },
  eyebrow: { fontSize:12, fontWeight:500, letterSpacing:'.2em', textTransform:'uppercase', color:'#FFDF00' },
  h2:      { fontSize:38, fontWeight:700, letterSpacing:'-.02em', margin:'8px 0 30px' },
  grid:    { display:'grid', gridTemplateColumns:'repeat(3, 1fr)', gap:24 },
  card:    { borderTop:'1px solid rgba(255,255,255,.18)', paddingTop:18 },
  bar:     { width:40, height:4, background:'#FFDF00', marginBottom:14 },
  name:    { fontSize:19, fontWeight:700 },
  role:    { fontSize:12, letterSpacing:'.08em', textTransform:'uppercase', color:'rgba(255,255,255,.6)', margin:'3px 0 10px' },
  ph:      { fontSize:15, color:'#FFDF00', fontVariantNumeric:'tabular-nums' },
  email:   { fontSize:13, color:'rgba(255,255,255,.75)', marginTop:2 },
  bottom:  { display:'flex', alignItems:'flex-end', gap:24, marginTop:44, paddingTop:22, borderTop:'1px solid rgba(255,255,255,.18)' },
  logo:    { width:52, height:52, flex:'none' },
  fine:    { fontSize:10, lineHeight:1.5, color:'rgba(255,255,255,.5)', margin:0 },
};
window.MicroContact = MicroContact;
