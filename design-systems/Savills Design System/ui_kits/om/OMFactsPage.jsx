/* OMFactsPage.jsx — investment summary: a serif narrative and facts table on
   the left, a photo and a yellow-marked stat callout on the right. */
function OMFactsPage({ title, narrative, facts, photo, callout, page }) {
  return (
    <div style={s.page}>
      <div style={s.head}>
        <span style={s.eyebrow}>Investment Summary</span>
        <span style={s.run}><b>Savills</b> · Capital Markets</span>
      </div>
      <h2 style={s.title}>{title}</h2>
      <div style={s.rule} />
      <div style={s.cols}>
        <div>
          {narrative.map((p, i) => <p key={i} style={s.body}>{p}</p>)}
          <table style={s.table}><tbody>
            {facts.map((r, i) => (
              <tr key={i}><td style={s.k}>{r[0]}</td><td style={s.v}>{r[1]}</td></tr>
            ))}
          </tbody></table>
        </div>
        <div>
          <div style={{ ...s.photo, backgroundImage:`url(${photo})` }} />
          <div style={s.callout}>
            <div style={s.cv}>{callout.value}</div>
            <div style={s.cl}>{callout.label}</div>
          </div>
        </div>
      </div>
      <div style={s.foot}><span>Strictly Private &amp; Confidential</span><span>{page}</span></div>
    </div>
  );
}
const s = {
  page:   { position:'relative', width:'100%', aspectRatio:'11/8.5', background:'#fff', color:'#25273A', fontFamily:"'Gotham','Montserrat',sans-serif", padding:'34px 40px 28px', boxSizing:'border-box', display:'flex', flexDirection:'column' },
  head:   { display:'flex', justifyContent:'space-between', alignItems:'baseline' },
  eyebrow:{ fontSize:11, fontWeight:500, letterSpacing:'.18em', textTransform:'uppercase', color:'#6A769F' },
  run:    { fontSize:11, letterSpacing:'.06em', color:'#79828C' },
  title:  { fontSize:34, fontWeight:700, letterSpacing:'-.015em', margin:'16px 0 0' },
  rule:   { width:64, height:5, background:'#FFDF00', margin:'14px 0 20px' },
  cols:   { display:'grid', gridTemplateColumns:'1.25fr 1fr', gap:36, flex:1 },
  body:   { fontFamily:"'FreightText Pro','Domine',Georgia,serif", fontSize:14.5, lineHeight:1.6, margin:'0 0 12px' },
  table:  { width:'100%', borderCollapse:'collapse', marginTop:8 },
  k:      { padding:'9px 0', borderBottom:'1px solid #E6E8EC', fontSize:13, color:'#565C69' },
  v:      { padding:'9px 0', borderBottom:'1px solid #E6E8EC', fontSize:13, fontWeight:500, textAlign:'right', fontVariantNumeric:'tabular-nums' },
  photo:  { width:'100%', aspectRatio:'4/3', backgroundSize:'cover', backgroundPosition:'center' },
  callout:{ background:'#25273A', color:'#fff', borderLeft:'6px solid #FFDF00', padding:'20px 22px', marginTop:14 },
  cv:     { fontSize:44, fontWeight:700, letterSpacing:'-.02em', lineHeight:1, fontVariantNumeric:'tabular-nums' },
  cl:     { fontSize:12, letterSpacing:'.12em', textTransform:'uppercase', color:'rgba(255,255,255,.7)', marginTop:8 },
  foot:   { display:'flex', justifyContent:'space-between', marginTop:16, paddingTop:12, borderTop:'1px solid #E6E8EC', fontSize:10, letterSpacing:'.08em', color:'#79828C' },
};
window.OMFactsPage = OMFactsPage;
