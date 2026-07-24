/* MicroFacts.jsx — a key-numbers band. Big Gotham figures over yellow rules. */
function MicroFacts({ facts }) {
  return (
    <section id="facts" style={s.band}>
      <div style={s.grid}>
        {facts.map((f, i) => (
          <div key={i} style={s.cell}>
            <div style={s.v}>{f[1]}</div>
            <div style={s.l}>{f[0]}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
const s = {
  band: { background:'#fff', padding:'56px 40px' },
  grid: { display:'grid', gridTemplateColumns:'repeat(4, 1fr)', gap:32, maxWidth:1120, margin:'0 auto' },
  cell: { borderTop:'5px solid #FFDF00', paddingTop:18 },
  v:    { fontFamily:"'Gotham','Montserrat',sans-serif", fontSize:46, fontWeight:700, letterSpacing:'-.02em', lineHeight:1, color:'#25273A', fontVariantNumeric:'tabular-nums' },
  l:    { fontSize:12, fontWeight:500, letterSpacing:'.12em', textTransform:'uppercase', color:'#79828C', marginTop:10 },
};
window.MicroFacts = MicroFacts;
