export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="skeleton mb-4" style={{ height: 36, width: 260 }} />
      <div className="grid-cards">
        {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 96 }} />)}
      </div>
      <div className="skeleton mt-4" style={{ height: 260 }} />
    </div>
  );
}
