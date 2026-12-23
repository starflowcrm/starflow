export function AdminLoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 text-red-400 text-sm">
      {message}{" "}
      <button onClick={onRetry} className="underline hover:text-red-300">Try again</button>
    </div>
  );
}

export function AdminLoading() {
  return <div role="status" className="text-white/50 text-sm">Loading...</div>;
}
