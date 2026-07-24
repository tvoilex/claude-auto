/* OMSectionDivider.jsx — the signature full-bleed yellow section opener
   (guide p15): white Gotham Bold title, navy kicker, oversized ghost number. */
function OMSectionDivider({ number, kicker, title }) {
  return (
    <div style={s.page}>
      <div style={s.kicker}>{kicker}</div>
      <h2 style={s.title}>{title}</h2>
      <div style={s.rule} />
      <div style={s.num}>{number}</div>
      <img src="../../assets/savills-wordmark.svg" style={s.mark} alt="Savills" />
    </div>
  );
}
const s = {
  page:   { position:'relative', width:'100%', aspectRatio:'11/8.5', background:'#FFDF00', overflow:'hidden', color:'#25273A', fontFamily:"'Gotham','Montserrat',sans-serif", padding:'56px 60px', boxSizing:'border-box', display:'flex', flexDirection:'column', justifyContent:'center' },
  kicker: { fontSize:14, fontWeight:500, letterSpacing:'.24em', textTransform:'uppercase', color:'#25273A', position:'relative', zIndex:2 },
  title:  { fontSize:82, fontWeight:700, lineHeight:.98, letterSpacing:'-.02em', margin:'16px 0 0', color:'#fff', position:'relative', zIndex:2 },
  rule:   { width:110, height:6, background:'#CE181E', marginTop:26, position:'relative', zIndex:2 },
  num:    { position:'absolute', right:40, bottom:-30, fontSize:300, fontWeight:700, lineHeight:.8, color:'rgba(37,39,58,.12)', zIndex:1 },
  mark:   { position:'absolute', left:60, bottom:34, width:120, zIndex:2, opacity:.9 },
};
window.OMSectionDivider = OMSectionDivider;
