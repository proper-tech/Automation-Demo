// Grey shapes in the place of the content while a page loads, so the page doesn't jump when it arrives.
export function Loading({ rows = 3, narrow = false, bare = false }: { rows?: number; narrow?: boolean; bare?: boolean }) {
  const blocks = (
    <div role="status" className="skeleton">
      <span className="sr-only">Ачаалж байна…</span>
      {!bare && <span className="sk sk-title" />}
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className="sk sk-card" />
      ))}
    </div>
  );
  return bare ? blocks : <div className={narrow ? "page narrow" : "page"}>{blocks}</div>;
}
