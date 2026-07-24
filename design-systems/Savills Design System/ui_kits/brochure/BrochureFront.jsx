/* BrochureFront.jsx — front page of a Savills B2B property flyer.
   Photo-led hero with a yellow status tag and the logo square upper-right,
   then a navy headline, a serif intro line and a three-up facts strip.
   Models the client/B2B property template on guide p27. */
function BrochureFront({ photo, tag, address, name, intro, facts }) {
  return (
    <div style={s.page}>
      <div style={s.hero}>
        <img src={photo} style={s.photo} alt="" />
        <span style={s.tag}>{tag}</span>
        <img src="../../assets/savills-logo.svg" style={s.logo} alt="Savills" />
      </div>
      <div style={s.body}>
        <div style={s.eyebrow}>{address}</div>
        <h1 style={s.name}>{name}</h1>
        <div style={s.rule} />
        <p style={s.intro}>{intro}</p>
        <div style={s.facts}>
          {facts.map((f, i) => (
            <div key={i} style={s.fact}>
              <div style={s.factV}>{f[1]}</div>
              <div style={s.factL}>{f[0]}</div>
            </div>
          ))}
        </div>
        <div style={s.foot}><span>savills.us</span><span>+1 212 326 1000</span></div>
      </div>
    </div>
  );
}

const s = {
  page:   { position:'relative', width:'100%', aspectRatio:'8.5/11', background:'#fff', color:'#25273A', fontFamily:"'Gotham','Montserrat',sans-serif", overflow:'hidden', display:'flex', flexDirection:'column' },
  hero:   { position:'relative', height:'52%', background:'#25273A' },
  photo:  { position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'cover' },
  tag:    { position:'absolute', top:22, left:22, background:'#FFDF00', color:'#25273A', fontWeight:700, fontSize:12, letterSpacing:'.14em', textTransform:'uppercase', padding:'6px 12px' },
  logo:   { position:'absolute', top:22, right:22, width:64, height:64 },
  body:   { flex:1, padding:'30px 34px 26px', display:'flex', flexDirection:'column' },
  eyebrow:{ fontSize:12, fontWeight:500, letterSpacing:'.16em', textTransform:'uppercase', color:'#6A769F' },
  name:   { fontSize:40, fontWeight:700, letterSpacing:'-.015em', lineHeight:1.02, margin:'6px 0 0' },
  rule:   { width:64, height:5, background:'#FFDF00', margin:'16px 0 18px' },
  intro:  { fontFamily:"'FreightText Pro','Domine',Georgia,serif", fontSize:18, lineHeight:1.5, color:'#25273A', margin:0, maxWidth:'46ch' },
  facts:  { display:'flex', gap:34, marginTop:'auto', paddingTop:22 },
  fact:   { },
  factV:  { fontSize:26, fontWeight:700, fontVariantNumeric:'tabular-nums', letterSpacing:'-.01em' },
  factL:  { fontSize:11, letterSpacing:'.1em', textTransform:'uppercase', color:'#79828C', marginTop:2 },
  foot:   { display:'flex', justifyContent:'space-between', alignItems:'center', marginTop:20, paddingTop:14, borderTop:'1px solid #E6E8EC', fontSize:12, letterSpacing:'.08em', color:'#79828C' },
};

window.BrochureFront = BrochureFront;
