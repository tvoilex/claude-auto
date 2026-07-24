/* BrochureFront.jsx — Front page of an 8.5×11 property flyer: top photo
   with :: FOR SALE marker + reversed wordmark, then name, facts grid,
   and a broker strip. Models the 2011 Brokerage property flyer (p.18). */
function BrochureFront({ photo, name, address, kicker, facts, broker }) {
  return (
    <div style={brFrStyles.page}>
      <div style={brFrStyles.photoArea}>
        <img src={photo} style={brFrStyles.photo} alt="" />
        <div style={brFrStyles.scrim} />
        <div style={brFrStyles.photoTL}>
          <span style={{ color: '#69BE28', fontWeight: 700 }}>::</span>&nbsp; FOR SALE
        </div>
        <img src="../../assets/cbre-logo-reverse.svg" style={brFrStyles.logo} alt="CBRE" />
      </div>

      <div style={brFrStyles.body}>
        <div style={brFrStyles.kicker}>{kicker}</div>
        <h1 style={brFrStyles.name}>{name}</h1>
        <div style={brFrStyles.address}>{address}</div>

        <div style={brFrStyles.factGrid}>
          {facts.map((f) => (
            <div key={f.label} style={brFrStyles.fact}>
              <div style={brFrStyles.factLabel}>{f.label}</div>
              <div style={brFrStyles.factValue}>{f.value}</div>
            </div>
          ))}
        </div>

        <div style={brFrStyles.brokerStrip}>
          <div style={brFrStyles.brokerTitle}>For more information, please contact:</div>
          <div style={brFrStyles.brokerLine}>
            <span style={brFrStyles.brokerName}>{broker.name}</span> · {broker.title} · {broker.phone} · {broker.email}
          </div>
        </div>
      </div>

      <footer style={brFrStyles.foot}>
        <span>&copy;2011 CB Richard Ellis, Inc. The information above has been obtained from sources believed reliable.</span>
        <span>www.cbre.com/listings</span>
      </footer>
    </div>
  );
}

const brFrStyles = {
  page: { width: '100%', aspectRatio: '8.5/11', background: '#fff', display: 'flex', flexDirection: 'column', boxSizing: 'border-box', fontFamily: "'Jost',sans-serif", color: '#00011F', overflow: 'hidden' },
  photoArea: { position: 'relative', flex: '0 0 55%', overflow: 'hidden' },
  photo: { width: '100%', height: '100%', objectFit: 'cover' },
  scrim: { position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(0,0,0,.4) 0%, transparent 30%, transparent 70%, rgba(0,0,0,.4) 100%)' },
  photoTL: { position: 'absolute', top: 20, left: 24, color: '#fff', fontSize: 11, letterSpacing: '.20em', textTransform: 'uppercase' },
  logo: { position: 'absolute', bottom: 18, right: 24, height: 22 },
  body: { padding: '24px 30px', flex: 1, display: 'flex', flexDirection: 'column' },
  kicker: { fontSize: 10, letterSpacing: '.22em', textTransform: 'uppercase', color: '#818A8F', marginBottom: 6 },
  name: { fontSize: 34, fontWeight: 300, lineHeight: 1.0, margin: '0 0 6px', letterSpacing: '-0.01em' },
  address: { fontSize: 13, color: '#818A8F', letterSpacing: '.04em', marginBottom: 18 },
  factGrid: { display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 1, background: '#EAEAEA', border: '1px solid #EAEAEA' },
  fact: { background: '#fff', padding: '12px 14px' },
  factLabel: { fontSize: 9, letterSpacing: '.16em', textTransform: 'uppercase', color: '#818A8F' },
  factValue: { fontSize: 20, fontWeight: 500, marginTop: 2, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.01em' },
  brokerStrip: { marginTop: 'auto', borderTop: '2px solid #006A4D', paddingTop: 12 },
  brokerTitle: { fontSize: 10, letterSpacing: '.18em', textTransform: 'uppercase', color: '#818A8F', marginBottom: 4 },
  brokerLine: { fontSize: 12, lineHeight: 1.5 },
  brokerName: { fontWeight: 700 },
  foot: { display: 'flex', justifyContent: 'space-between', padding: '8px 30px 12px', fontSize: 7, color: '#818A8F', borderTop: '1px solid #EAEAEA' },
};

window.BrochureFront = BrochureFront;
