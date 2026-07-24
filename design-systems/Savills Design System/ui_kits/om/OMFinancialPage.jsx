/* OMFinancialPage.jsx — financial summary: three headline stat tiles over a
   cash-flow table. Numbers set tabular, navy on white, yellow top rules. */
function OMFinancialPage({ title, stats, rows, note, page }) {
  return (
    <div style={s.page}>
      <div style={s.head}>
        <span style={s.eyebrow}>Financial Summary</span>
        <span style={s.run}><b>Savills</b> · Capital Markets</span>
      </div>
      <h2 style={s.title}>{title}</h2>
      <div style={s.rule} />
      <div style={s.stats}>
        {stats.map((st, i) => (
          <div key={i} style={s.stat}>
            <div style={s.sv}>{st.value}</div>
            <div style={s.sl}>{st.label}</div>
          </div>
        ))}
      </div>
      <table style={s.table}>
        <thead><tr>
          <th style={s.th}>Year ending</th><th style={s.thr}>Gross income</th>
          <th style={s.thr}>Net operating income</th><th style={s.thr}>Cap rate</th>
        </tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td style={s.k}>{r[0]}</td><td style={s.v}>{r[1]}</td>
              <td style={s.v}>{r[2]}</td><td style={s.v}>{r[3]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p style={s.note}>{note}</p>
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
  stats:  { display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:26, marginBottom:26 },
  stat:   { borderTop:'5px solid #FFDF00', paddingTop:16 },
  sv:     { fontSize:40, fontWeight:700, letterSpacing:'-.02em', lineHeight:1, fontVariantNumeric:'tabular-nums' },
  sl:     { fontSize:12, letterSpacing:'.1em', textTransform:'uppercase', color:'#79828C', marginTop:8 },
  table:  { width:'100%', borderCollapse:'collapse' },
  th:     { textAlign:'left', fontSize:10.5, letterSpacing:'.1em', textTransform:'uppercase', color:'#79828C', padding:'0 0 10px', borderBottom:'2px solid #25273A' },
  thr:    { textAlign:'right', fontSize:10.5, letterSpacing:'.1em', textTransform:'uppercase', color:'#79828C', padding:'0 0 10px', borderBottom:'2px solid #25273A' },
  k:      { padding:'10px 0', borderBottom:'1px solid #E6E8EC', fontSize:13 },
  v:      { padding:'10px 0', borderBottom:'1px solid #E6E8EC', fontSize:13, fontWeight:500, textAlign:'right', fontVariantNumeric:'tabular-nums' },
  note:   { fontFamily:"'FreightText Pro','Domine',Georgia,serif", fontSize:12.5, lineHeight:1.5, color:'#565C69', marginTop:16 },
  foot:   { display:'flex', justifyContent:'space-between', marginTop:'auto', paddingTop:12, borderTop:'1px solid #E6E8EC', fontSize:10, letterSpacing:'.08em', color:'#79828C' },
};
window.OMFinancialPage = OMFinancialPage;
