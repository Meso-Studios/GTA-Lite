import { useState } from 'react';
import type { Game, HudState } from '../game/Game';

interface BankModalProps {
  game: Game;
  hud: HudState;
}

const QUICK_AMOUNTS = [100, 500, 1000, 2500, 10000];

export function BankModal({ game, hud }: BankModalProps) {
  const info = hud.bankModalInfo;
  const [tab, setTab] = useState<'deposit' | 'withdraw'>('deposit');
  const [customAmt, setCustomAmt] = useState('500');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [, setTick] = useState(0);

  if (!info) return null;

  const isBank = info.kind === 'bank';
  const transactions = game.banking.transactions;

  const runAction = (amount: number) => {
    const res = tab === 'deposit' ? game.bankDeposit(amount) : game.bankWithdraw(amount);
    setFeedback({ ok: res.ok, text: res.message });
    setTick((t) => t + 1);
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(customAmt);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setFeedback({ ok: false, text: 'Enter a valid dollar amount.' });
      return;
    }
    runAction(Math.floor(parsed));
  };

  const handleStartRobbery = () => {
    const res = game.bankStartRobbery(info.id);
    if (!res.ok) {
      setFeedback({ ok: false, text: res.message });
    }
    setTick((t) => t + 1);
  };

  return (
    <div
      role="dialog"
      aria-label="NovaBank Terminal"
      data-testid="bank-modal"
      className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-3 sm:p-5"
    >
      {/* Brushed-Steel GTA ATM / Branch Kiosk Surround Frame */}
      <div className="w-[min(620px,96vw)] rounded-2xl border-2 border-[#6e7787]/65 bg-gradient-to-b from-[#3b414d] via-[#262b34] to-[#171a21] p-2.5 sm:p-3.5 shadow-[0_28px_80px_rgba(0,0,0,0.95),inset_0_1px_1px_rgba(255,255,255,0.3)]">
        {/* Top Hardware Fascia (Card Reader Indicator & Network Stamp) */}
        <div className="mb-2 flex items-center justify-between px-2 text-[10px] font-black uppercase tracking-[0.24em] text-zinc-300">
          <div className="flex items-center gap-2">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-400" />
            <span>{isBank ? 'NOVABANK BRANCH KIOSK · SECURE LINK' : 'FLEECA / NOVABANK 24HR ATM'}</span>
          </div>
          <div className="hidden items-center gap-2 sm:flex">
            <span className="text-zinc-400">CARD SLOT</span>
            <div className="flex h-3 w-12 items-center justify-center rounded-sm border border-emerald-400/60 bg-black">
              <div className="h-0.5 w-8 bg-emerald-400" />
            </div>
          </div>
        </div>

        {/* Recessed Crisp GTA Maze Bank Display Screen */}
        <div className="overflow-hidden rounded-xl border-2 border-black bg-[#f2f4f7] text-zinc-900 shadow-[inset_0_2px_10px_rgba(0,0,0,0.25)]">
          {/* Signature Crimson Maze/NovaBank Header Banner */}
          <div className="flex items-center justify-between border-b-4 border-[#7f1018] bg-[#c81e2b] px-4 py-3.5 text-white sm:px-5">
            <div className="flex items-center gap-3">
              {/* Geometric Maze/NovaBank Crest */}
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border-2 border-white/85 bg-[#991520] shadow">
                <svg viewBox="0 0 32 32" className="h-7 w-7 fill-none stroke-white" strokeWidth="2.4">
                  <polygon points="16,3 28,10 28,22 16,29 4,22 4,10" />
                  <path d="M11 21V11l10 10V11" strokeLinecap="square" />
                </svg>
              </div>
              <div>
                <div className="text-[10px] font-black uppercase tracking-[0.28em] text-red-100">
                  NOVABANK · INVEST IN SAN NOVA
                </div>
                <h2 className="gta-font text-2xl leading-tight tracking-wider text-white sm:text-[28px]">
                  {info.name}
                </h2>
              </div>
            </div>
            <button
              type="button"
              aria-label="Close Bank Terminal"
              onClick={() => game.closeBankModal()}
              className="rounded border border-white/40 bg-[#8c131c] px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider text-white transition hover:bg-black/60"
            >
              Exit (Esc)
            </button>
          </div>

          <div className="space-y-3.5 p-4 sm:p-5">
            {/* Account Balance Cards */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-zinc-300 bg-white p-3 shadow-sm">
                <div className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-500">
                  Cash on Hand
                </div>
                <div className="gta-font mt-0.5 text-3xl text-emerald-700">
                  ${hud.money.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg border-2 border-[#c81e2b]/35 bg-white p-3 shadow-sm">
                <div className="text-[10px] font-black uppercase tracking-[0.2em] text-[#b91c26]">
                  NovaBank Balance
                </div>
                <div className="gta-font mt-0.5 text-3xl text-zinc-900">
                  ${hud.bankBalance.toLocaleString()}
                </div>
              </div>
            </div>

            {/* GTA Centered Deposit / Withdraw Menu Tabs */}
            <div className="grid grid-cols-2 gap-2 rounded-lg bg-zinc-200 p-1">
              <button
                type="button"
                onClick={() => {
                  setTab('deposit');
                  setFeedback(null);
                }}
                className={`rounded-md py-2 text-xs font-black uppercase tracking-[0.18em] transition ${
                  tab === 'deposit'
                    ? 'bg-[#c81e2b] text-white shadow'
                    : 'text-zinc-700 hover:bg-white/70'
                }`}
              >
                Deposit Cash
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('withdraw');
                  setFeedback(null);
                }}
                className={`rounded-md py-2 text-xs font-black uppercase tracking-[0.18em] transition ${
                  tab === 'withdraw'
                    ? 'bg-zinc-900 text-white shadow'
                    : 'text-zinc-700 hover:bg-white/70'
                }`}
              >
                Withdraw Cash
              </button>
            </div>

            {/* Chunky GTA Denomination Buttons */}
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {QUICK_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => runAction(amt)}
                  className="rounded-md border border-zinc-300 bg-white py-2 text-xs font-black text-zinc-900 shadow-sm transition hover:border-[#c81e2b] hover:bg-red-50"
                >
                  ${amt.toLocaleString()}
                </button>
              ))}
              <button
                type="button"
                onClick={() => runAction(tab === 'deposit' ? hud.money : hud.bankBalance)}
                className="rounded-md border border-[#991b1b] bg-[#c81e2b] py-2 text-xs font-black uppercase tracking-wider text-white shadow-sm transition hover:bg-[#a61722]"
              >
                ALL
              </button>
            </div>

            {/* Custom Dollar Entry */}
            <form onSubmit={handleCustomSubmit} className="flex gap-2">
              <div className="relative flex-1">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm font-black text-zinc-500">
                  $
                </span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  aria-label="Custom dollar amount"
                  value={customAmt}
                  onKeyDown={(e) => {
                    if (e.key !== 'Escape') e.stopPropagation();
                  }}
                  onChange={(e) => setCustomAmt(e.target.value)}
                  className="w-full rounded-md border border-zinc-300 bg-white py-2 pl-7 pr-3 font-mono text-sm font-bold text-zinc-900 focus:border-[#c81e2b] focus:outline-none"
                  placeholder="Enter amount"
                />
              </div>
              <button
                type="submit"
                className={`rounded-md px-5 py-2 text-xs font-black uppercase tracking-[0.18em] text-white shadow-sm transition ${
                  tab === 'deposit'
                    ? 'bg-[#c81e2b] hover:bg-[#a61722]'
                    : 'bg-zinc-900 hover:bg-zinc-800'
                }`}
              >
                {tab === 'deposit' ? 'Deposit' : 'Withdraw'}
              </button>
            </form>

            {feedback && (
              <div
                className={`rounded-md border px-3 py-2 text-xs font-bold ${
                  feedback.ok
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'border-red-300 bg-red-50 text-red-800'
                }`}
              >
                {feedback.text}
              </div>
            )}

            {/* Receipt-Style Transaction Log */}
            <div className="rounded-lg border border-zinc-300 bg-white p-3">
              <div className="mb-1.5 flex items-center justify-between border-b border-dashed border-zinc-300 pb-1 text-[10px] font-black uppercase tracking-[0.2em] text-zinc-500">
                <span>Transaction Receipt Log</span>
                <span className="font-mono">ACCT #SN-4092</span>
              </div>
              <div className="max-h-28 space-y-1 overflow-y-auto pr-1 font-mono text-[11px]">
                {transactions.slice(0, 6).map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between rounded bg-zinc-50 px-2.5 py-1"
                  >
                    <span className="truncate text-zinc-800">
                      {tx.label}{' '}
                      <span className="ml-1 text-[10px] text-zinc-400">{tx.timestamp}</span>
                    </span>
                    <span
                      className={`ml-2 shrink-0 font-extrabold ${
                        tx.amount >= 0 ? 'text-emerald-700' : 'text-[#c81e2b]'
                      }`}
                    >
                      {tx.amount >= 0 ? '+' : '-'}${Math.abs(tx.amount).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Bank Robbery Option (Branches Only) */}
            {isBank && !hud.heist.active && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-red-700 bg-[#1c0a0d] px-4 py-3 text-white">
                <div>
                  <div className="text-xs font-black uppercase tracking-[0.22em] text-red-400">
                    High-Risk Vault Breach
                  </div>
                  <div className="text-[11px] text-white/80">
                    Trip silent alarm, drill the main vault, bag cash stacks & evade 4-star SNPD.
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="start-robbery-btn"
                  onClick={handleStartRobbery}
                  className="rounded-md bg-[#dc2626] px-4 py-2 text-xs font-black uppercase tracking-wider text-white shadow hover:bg-red-500"
                >
                  Rob Bank
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Bottom ATM Recessed Cash Dispenser Hardware Slot */}
        <div className="mt-2 flex items-center justify-between px-3 text-[9px] font-bold uppercase tracking-[0.24em] text-zinc-400">
          <span>SAN NOVA RESERVE NETWORK</span>
          <div className="flex items-center gap-2">
            <span>{isBank ? 'RECEIPT TRAY' : 'CASH DISPENSER'}</span>
            <div className="h-2 w-24 rounded-sm border border-zinc-600 bg-black shadow-[inset_0_2px_4px_rgba(0,0,0,0.95)]" />
          </div>
        </div>
      </div>
    </div>
  );
}
