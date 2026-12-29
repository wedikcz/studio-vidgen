import Link from 'next/link';
import { Film, ArrowLeft } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#09090d] text-[#f2f2f7] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl bg-[#11111a] border border-[#242436] p-6 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-xl bg-[#e23be2]/15 border border-[#e23be2]/30 flex items-center justify-center text-[#e23be2]">
          <Film className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <p className="text-xs font-mono uppercase tracking-widest text-[#8d8da6]">404 · Scene Missing</p>
          <h1 className="text-xl font-bold text-white">Studio Route Not Found</h1>
          <p className="text-xs text-[#9a9ab4]">
            The requested scene or endpoint does not exist. Return to the main NLE timeline.
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#e23be2] hover:bg-[#cf30cf] text-xs font-semibold text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Studio VidGen PRO</span>
        </Link>
      </div>
    </div>
  );
}
