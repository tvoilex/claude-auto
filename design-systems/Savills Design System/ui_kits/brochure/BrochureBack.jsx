/* BrochureBack.jsx — reverse page of the Savills property flyer.
   A description column, a specification table, adviser contacts and the
   standard reliability disclaimer set in fine print with the logo. */
function BrochureBack({ heading, description, spec, advisers, disclaimer }) {
  return (
    <div style={s.page}>
      <div style={s.eyebrow}>The Opportunity</div>
      <h2 style={s.heading}>{heading}</h2>
      <div style={s.rule} />

      <div style={s.cols}>
        <div style={s.left}>
          {description.map((p, i) => <p key={i} style={s.body}>{p}</p>)}
          <div style={s.advTitle}>Contact</div>
          <div style={s.advisers}>
            {advisers.map((a, i) => (
              <div key={i} style={s.adv}>
                <div style={s.advName}>{a.name}</div>
                <div style={s.advRole}>{a.role}</div>
                <div style={s.advPh}>{a.phone}</div>
              </div>
            ))}
          </div>
        </div>
        <div style={s.right}>
          <div style={s.specCap}>Specification</div>
          <table style={s.table}>
            <tbody>
              {spec.map((r, i) => (
                <tr key={i}>
                  <td style={s.k}>{r[0]}</td>
                  <td style={s.v}>{r[1]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div style={s.footer}>
        <p style={s.fine}>{disclaimer}</p>
        <img src="../../assets/savills-logo.svg" style={s.logo} alt="Savills" />
      </div>
    </div>
  );
}

const s = {
  page:    { position:'relative', width:'100%', aspectRatio:'8.5/11', background:'#fff', color:'#25273A', fontFamily:"'Gotham','Montserrat',sans-serif", overflow:'hidden', display:'flex', flexDirection:'column', padding:'36px 34px 26px', boxSizing:'border-box' },
  eyebrow: { fontSize:12, fontWeight:500, letterSpacing:'.16em', textTransform:'uppercase', color:'#6A769F' },
  heading: { fontSize:30, fontWeight:700, letterSpacing:'-.015em', lineHeight:1.05, margin:'6px 0 0' },
  rule:    { width:64, height:5, background:'#FFDF00', margin:'16px 0 22px' },
  cols:    { display:'grid', gridTemplateColumns:'1.35fr 1fr', gap:32, flex:1 },
  left:    { display:'flex', flexDirection:'column' },
  body:    { fontFamily:"'FreightText Pro','Domine',Georgia,serif", fontSize:15, lineHeight:1.6, margin:'0 0 12px', color:'#25273A' },
  advTitle:{ fontSize:11, fontWeight:700, letterSpacing:'.14em', textTransform:'uppercase', color:'#25273A', margin:'auto 0 10px' },
  advisers:{ display:'flex', gap:26 },
  adv:     { },
  advName: { fontSize:14, fontWeight:700 },
  advRole: { fontSize:11, letterSpacing:'.06em', textTransform:'uppercase', color:'#79828C', margin:'2px 0 4px' },
  advPh:   { fontSize:13, fontVariantNumeric:'tabular-nums', color:'#CE181E' },
  right:   { background:'#EEE8E3', padding:'20px 22px' },
  specCap: { fontSize:11, fontWeight:500, letterSpacing:'.14em', textTransform:'uppercase', color:'#6A769F', marginBottom:12 },
  table:   { width:'100%', borderCollapse:'collapse' },
  k:       { padding:'9px 0', borderBottom:'1px solid #DAD3CC', fontSize:13, color:'#565C69' },
  v:       { padding:'9px 0', borderBottom:'1px solid #DAD3CC', fontSize:13, fontWeight:500, textAlign:'right', fontVariantNumeric:'tabular-nums' },
  footer:  { display:'flex', justifyContent:'space-between', alignItems:'flex-end', gap:20, marginTop:22, paddingTop:14, borderTop:'1px solid #E6E8EC' },
  fine:    { fontSize:9, lineHeight:1.45, color:'#79828C', margin:0, maxWidth:'62ch' },
  logo:    { width:48, height:48, flex:'none' },
};

window.BrochureBack = BrochureBack;
