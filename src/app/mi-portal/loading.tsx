export default function InvestorPortalLoading() {
  return <div role="status" aria-label="Cargando sección del inversionista">
    <div className="module-heading"><div><span className="eyebrow">Portal del inversionista</span><h1>Cargando sección...</h1></div></div>
    <div className="module-loading" aria-hidden="true"><i /><i /><i /><i /></div>
  </div>;
}
