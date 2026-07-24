/* OMTeamPage.jsx — Transaction team page with headshots + contacts.
   Opens with the guide's "For more information, please contact:" voice. */
function OMTeamPage({ team }) {
  return (
    <div style={teamStyles.page}>
      <header style={teamStyles.header}>
        <span><span style={{ color: '#69BE28', fontWeight: 700 }}>::</span>&nbsp; TRANSACTION TEAM</span>
        <span>06&nbsp; / &nbsp;Contacts</span>
      </header>

      <div style={teamStyles.intro}>
        <h2 style={teamStyles.h2}>For more information, please contact:</h2>
        <p style={teamStyles.lead}>CBRE&rsquo;s Capital Markets team is exclusively retained to advise on this opportunity. All inquiries should be directed to the professionals listed below.</p>
      </div>

      <div style={teamStyles.grid}>
        {team.map((p) => (
          <div key={p.email} style={teamStyles.person}>
            <div style={{ ...teamStyles.av, backgroundImage: `url(${p.avatar})` }} />
            <div>
              <div style={teamStyles.name}>{p.name}</div>
              <div style={teamStyles.title}>{p.title}</div>
              <div style={teamStyles.contact}>
                <div><span style={teamStyles.lbl}>T</span> {p.phone}</div>
                <div><span style={teamStyles.lbl}>@</span> {p.email}</div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <footer style={teamStyles.footer}>
        <span>&copy;2011 CB Richard Ellis, Inc. Capital Markets &middot; Institutional Group</span>
        <span>Page&nbsp; 12</span>
      </footer>
    </div>
  );
}

const teamStyles = {
  page: { position: 'relative', width: '100%', aspectRatio: '11/8.5', background: '#fff', padding: '30px 36px 22px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', fontFamily: "'Jost',sans-serif", color: '#00011F' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, letterSpacing: '.18em', textTransform: 'uppercase', color: '#818A8F', paddingBottom: 12, borderBottom: '1px solid #EAEAEA' },
  intro: { padding: '30px 0 22px', maxWidth: '70%' },
  h2: { fontSize: 30, fontWeight: 300, margin: '0 0 8px', letterSpacing: '-0.01em' },
  lead: { fontSize: 13, color: '#818A8F', lineHeight: 1.5, margin: 0 },
  grid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '18px 32px', flex: 1 },
  person: { display: 'flex', gap: 14, padding: '14px 0', borderTop: '2px solid #006A4D' },
  av: { width: 72, height: 72, backgroundSize: 'cover', backgroundPosition: 'center', filter: 'grayscale(1)', flexShrink: 0 },
  name: { fontSize: 15, fontWeight: 700, lineHeight: 1.1 },
  title: { fontSize: 11, color: '#818A8F', letterSpacing: '.06em', margin: '4px 0 10px' },
  contact: { fontSize: 11, lineHeight: 1.5 },
  lbl: { color: '#818A8F', display: 'inline-block', width: 14 },
  footer: { display: 'flex', justifyContent: 'space-between', fontSize: 8, color: '#818A8F', borderTop: '1px solid #EAEAEA', paddingTop: 8, marginTop: 14 },
};

window.OMTeamPage = OMTeamPage;
