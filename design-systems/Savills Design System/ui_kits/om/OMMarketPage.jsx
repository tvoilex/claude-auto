/* OMMarketPage.jsx — market context: a serif narrative beside a column chart
   built from the brand palette (steel-blue columns, one yellow-highlighted bar)
   with a Gotham Bold chart title, per the guide's chart rules. */
function OMMarketPage({ title, narrative, chartTitle, bars, source, page }) {
  const max = Math.max.apply(null, bars.map(b => b.value));
  return (
    <div style={s.page}>
      <div style={s.head}>
        <span style={s.eyebrow}>Market Context</span>
        <span style={s.run}><b>Savills</b> · Research</span>
      </div>
      <h2 style={s.title}>{title}</h2>
      <div style={s.rule} />
      <div style={s.cols}>
        <div>
          {narrative.map((p, i) => <p key={i} style={s.body}>{p}</p>)}
        </div>
        <div style={s.chartCard}>
          <div style={s.chartTitle}>{chartTitle}</div>
          <div style={s.chart}>
            {bars.map((b, i) => (
              <div key={i} style={s.col}>
                <div style={{ ...s.bar, height:`${(b.value / max) * 100}%`, background: b.highlight ? '#FFDF00' : '#6A769F' }}>
                  <span style={{ ...s.val, color: b.highlight ? '#25273A' : '#25273A' }}>{b.value}</span>
                </div>
                <div style={s.xl}>{b.label}</div>
              </div>
            ))}
          </div>
          <div style={s.source}>{source}</div>
        </div>
      </div>
      <div style={s.foot}><span>Strictly Private &amp; Confidential</span><span>{page}</span></div>
    </div>
  );
}
const s = {
  page:      { position:'relative', width:'100%', aspectRatio:'11/8.5', background:'#fff', color:'#25273A', fontFamily:"'Gotham','Montserrat',sans-serif", padding:'34px 40px 28px', boxSizing:'border-box', display:'flex', flexDirection:'column' },
  head:      { display:'flex', justifyContent:'space-between', alignItems:'baseline' },
  eyebrow:   { fontSize:11, fontWeight:500, letterSpacing:'.18em', textTransform:'uppercase', color:'#6A769F' },
  run:       { fontSize:11, letterSpacing:'.06em', color:'#79828C' },
  title:     { fontSize:34, fontWeight:700, letterSpacing:'-.015em', margin:'16px 0 0' },
  rule:      { width:64, height:5, background:'#FFDF00', margin:'14px 0 20px' },
  cols:      { display:'grid', gridTemplateColumns:'1fr 1.1fr', gap:36, flex:1 },
  body:      { fontFamily:"'FreightText Pro','Domine',Georgia,serif", fontSize:14.5, lineHeight:1.6, margin:'0 0 12px' },
  chartCard: { background:'#F4F5F7', padding:'20px 22px 16px', display:'flex', flexDirection:'column' },
  chartTitle:{ fontSize:13, fontWeight:700, letterSpacing:'.02em', marginBottom:16 },
  chart:     { flex:1, display:'flex', alignItems:'flex-end', gap:14, minHeight:200 },
  col:       { flex:1, display:'flex', flexDirection:'column', alignItems:'center', height:'100%', justifyContent:'flex-end' },
  bar:       { width:'100%', position:'relative', display:'flex', justifyContent:'center' },
  val:       { position:'absolute', top:-18, fontSize:12, fontWeight:700, fontVariantNumeric:'tabular-nums' },
  xl:        { fontSize:11, letterSpacing:'.06em', color:'#79828C', marginTop:8 },
  source:    { fontSize:10, color:'#9AA0A8', marginTop:12 },
  foot:      { display:'flex', justifyContent:'space-between', marginTop:16, paddingTop:12, borderTop:'1px solid #E6E8EC', fontSize:10, letterSpacing:'.08em', color:'#79828C' },
};
window.OMMarketPage = OMMarketPage;
