/* OMTeamPage.jsx — advisory team grid plus the standard reliability
   disclaimer set in fine print, on a cream page. */
function OMTeamPage({ title, blurb, advisers, disclaimer, page }) {
  return (
    <div style={s.page}>
      <div style={s.head}>
        <span style={s.eyebrow}>The Team</span>
        <span style={s.run}><b>Savills</b> · Capital Markets</span>
      </div>
      <h2 style={s.title}>{title}</h2>
      <div style={s.rule} />
      <p style={s.blurb}>{blurb}</p>
      <div style={s.grid}>
        {advisers.map((a, i) => (
          <div key={i} style={s.card}>
            <div style={{ ...s.ph, backgroundImage:`url(${a.photo})` }} />
            <div style={s.bar} />
            <div style={s.name}>{a.name}</div>
            <div style={s.role}>{a.role}</div>
            <div style={s.ph2}>{a.phone}</div>
            <div style={s.email}>{a.email}</div>
          </div>
        ))}
      </div>
      <div style={s.discBox}>
        <div style={s.discLabel}>Please note</div>
        <p style={s.fine}>{disclaimer}</p>
      </div>
      <div style={s.foot}>
        <span>Strictly Private &amp; Confidential</span>
        <span>{page}</span>
      </div>
    </div>
  );
}
const s = {
  page:    { position:'relative', width:'100%', aspectRatio:'11/8.5', background:'#EEE8E3', color:'#25273A', fontFamily:"'Gotham','Montserrat',sans-serif", padding:'34px 40px 28px', boxSizing:'border-box', display:'flex', flexDirection:'column' },
  head:    { display:'flex', justifyContent:'space-between', alignItems:'baseline' },
  eyebrow: { fontSize:11, fontWeight:500, letterSpacing:'.18em', textTransform:'uppercase', color:'#6A769F' },
  run:     { fontSize:11, letterSpacing:'.06em', color:'#79828C' },
  title:   { fontSize:34, fontWeight:700, letterSpacing:'-.015em', margin:'16px 0 0' },
  rule:    { width:64, height:5, background:'#FFDF00', margin:'14px 0 16px' },
  blurb:   { fontFamily:"'FreightText Pro','Domine',Georgia,serif", fontSize:15, lineHeight:1.55, margin:'0 0 22px', maxWidth:'70ch' },
  grid:    { display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:20 },
  card:    { background:'#fff', padding:'0 0 16px' },
  ph:      { width:'100%', aspectRatio:'1/1', backgroundSize:'cover', backgroundPosition:'center' },
  bar:     { width:36, height:4, background:'#FFDF00', margin:'14px 16px 10px' },
  name:    { fontSize:16, fontWeight:700, padding:'0 16px' },
  role:    { fontSize:10.5, letterSpacing:'.06em', textTransform:'uppercase', color:'#79828C', padding:'2px 16px 8px' },
  ph2:     { fontSize:13, color:'#CE181E', padding:'0 16px', fontVariantNumeric:'tabular-nums' },
  email:   { fontSize:11, color:'#565C69', padding:'2px 16px 0' },
  discBox: { marginTop:'auto', background:'#fff', borderLeft:'6px solid #FFDF00', padding:'12px 16px' },
  discLabel:{ fontSize:10, fontWeight:700, letterSpacing:'.1em', textTransform:'uppercase', marginBottom:5 },
  fine:    { fontSize:9, lineHeight:1.45, color:'#79828C', margin:0 },
  foot:    { display:'flex', justifyContent:'space-between', marginTop:12, paddingTop:10, borderTop:'1px solid #DAD3CC', fontSize:10, letterSpacing:'.08em', color:'#79828C' },
};
window.OMTeamPage = OMTeamPage;
