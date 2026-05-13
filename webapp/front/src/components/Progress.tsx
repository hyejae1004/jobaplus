export function Progress({ value }: { value: number }) {
  return (
    <div className="progress">
      <i style={{ width: `${Math.max(4, Math.min(value, 100))}%` }} />
    </div>
  );
}

