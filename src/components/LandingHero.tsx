import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Compass,
  Play,
  RotateCcw,
  Search,
  Shield,
  User,
  X,
} from 'lucide-react';
import { Galaxy } from './Galaxy';

const LANDING_STAR_COLORS = ['#00D4FF', '#22D3EE', '#4ADE80', '#E2E8F0'];

interface LandingHeroProps {
  onRunDiscovery: () => void;
  onStartNewDiscovery: () => void;
  onContinueDiscovery: () => void;
  shouldConfirmExistingSession: boolean;
  onNavigateTab: (tab: 'discovery' | 'validation' | 'evaluation' | 'research' | 'recent') => void;
  onOpenPrivacy: (anchorEl: HTMLElement) => void;
  canGoBack: boolean;
  canGoForward: boolean;
  onGoBack: () => void;
  onGoForward: () => void;
  recentCount: number;
  targetCount: number;
}

export const LandingHero: React.FC<LandingHeroProps> = ({
  onRunDiscovery,
  onStartNewDiscovery,
  onContinueDiscovery,
  shouldConfirmExistingSession,
  onNavigateTab,
  onOpenPrivacy,
  canGoBack,
  canGoForward,
  onGoBack,
  onGoForward,
  recentCount,
  targetCount,
}) => {
  const [profileOpen, setProfileOpen] = useState(false);
  const [sessionPromptOpen, setSessionPromptOpen] = useState(false);
  const profileContainerRef = useRef<HTMLDivElement | null>(null);
  const profileBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!profileOpen && !sessionPromptOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        profileOpen &&
        profileContainerRef.current &&
        !profileContainerRef.current.contains(e.target as Node)
      ) {
        setProfileOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProfileOpen(false);
        setSessionPromptOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [profileOpen, sessionPromptOpen]);

  const handleLaunchClick = () => {
    if (shouldConfirmExistingSession) {
      setSessionPromptOpen(true);
      return;
    }
    onRunDiscovery();
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden flex flex-col justify-between chemgen-hero-bg select-none">
      {/* Cosmic Space Starfield Layer */}
      <div className="fixed inset-0 pointer-events-none z-0" aria-hidden="true">
        <Galaxy
          density={0.95}
          glowIntensity={0.42}
          flareIntensity={1.0}
          starSpeed={0.3}
          layers={3}
          dpr={1}
          mouseRepulsion={false}
          clickWarp={false}
          starColors={LANDING_STAR_COLORS}
          transparent={true}
          opacity={0.92}
        />
      </div>

      {/* Floating Neon Molecular Lattices & Bottom Flask Scene */}
      <div className="absolute inset-0 pointer-events-none z-[1] overflow-hidden" aria-hidden="true">
        {/* Upper-Right Electric Blue -> Green Aromatic Lattice */}
        <svg
          viewBox="0 0 420 420"
          className="chemgen-float-slow absolute -top-10 -right-12 w-[260px] sm:w-[340px] md:w-[420px] opacity-85"
          fill="none"
        >
          <defs>
            <linearGradient id="cgMolRightGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#00D4FF" />
              <stop offset="52%" stopColor="#22D3EE" />
              <stop offset="100%" stopColor="#4ADE80" />
            </linearGradient>
            <filter id="cgNeonGlow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <g stroke="url(#cgMolRightGrad)" strokeWidth="2.4" opacity="0.9">
            {/* Hexagon 1 */}
            <polygon points="150,48 194,74 194,124 150,150 106,124 106,74" />
            {/* Hexagon 2 */}
            <polygon points="238,48 282,74 282,124 238,150 194,124 194,74" />
            {/* Hexagon 3 (lower center) */}
            <polygon points="194,124 238,150 238,200 194,226 150,200 150,150" />
            {/* Fused right green ring */}
            <polygon points="282,124 332,144 352,192 316,232 264,218 238,150" />
            {/* Lower extension */}
            <polygon points="264,218 316,232 326,284 280,316 236,288 238,200" />
            {/* Side branches */}
            <line x1="150" y1="48" x2="150" y2="14" />
            <line x1="282" y1="74" x2="326" y2="48" />
            <line x1="150" y1="200" x2="104" y2="226" />
            <line x1="352" y1="192" x2="394" y2="188" />
            <line x1="280" y1="316" x2="294" y2="364" />
          </g>
          {/* Glowing Atom Nodes */}
          <g>
            {[
              [150, 48, '#00D4FF'],
              [194, 74, '#00D4FF'],
              [194, 124, '#22D3EE'],
              [150, 150, '#00D4FF'],
              [106, 124, '#00D4FF'],
              [106, 74, '#00D4FF'],
              [238, 48, '#22D3EE'],
              [282, 74, '#4ADE80'],
              [282, 124, '#4ADE80'],
              [238, 150, '#22D3EE'],
              [238, 200, '#4ADE80'],
              [194, 226, '#22D3EE'],
              [150, 200, '#00D4FF'],
              [332, 144, '#4ADE80'],
              [352, 192, '#4ADE80'],
              [316, 232, '#4ADE80'],
              [264, 218, '#22D3EE'],
              [326, 284, '#4ADE80'],
              [280, 316, '#4ADE80'],
              [236, 288, '#22D3EE'],
              [326, 48, '#4ADE80'],
              [104, 226, '#00D4FF'],
              [294, 364, '#4ADE80'],
            ].map(([cx, cy, col], idx) => (
              <g key={idx}>
                <circle cx={Number(cx)} cy={Number(cy)} r="7" fill="#030B16" stroke={String(col)} strokeWidth="2.5" />
                <circle cx={Number(cx)} cy={Number(cy)} r="2.2" fill="#FFFFFF" />
              </g>
            ))}
          </g>
        </svg>

        {/* Left Peripheral Electric-Blue Molecular Lattice */}
        <svg
          viewBox="0 0 260 280"
          className="chemgen-float-reverse hidden sm:block absolute top-[44%] -left-10 w-[170px] md:w-[220px] opacity-75"
          fill="none"
        >
          <g stroke="#00D4FF" strokeWidth="2.2" opacity="0.82">
            <polygon points="88,48 134,74 134,126 88,152 42,126 42,74" />
            <polygon points="134,126 180,152 180,204 134,230 88,204 88,152" />
            <line x1="88" y1="48" x2="88" y2="14" />
            <line x1="134" y1="74" x2="176" y2="50" />
            <line x1="180" y1="152" x2="220" y2="128" />
            <line x1="88" y1="204" x2="48" y2="232" />
          </g>
          {[
            [88, 48],
            [134, 74],
            [134, 126],
            [88, 152],
            [42, 126],
            [42, 74],
            [180, 152],
            [180, 204],
            [134, 230],
            [88, 204],
          ].map(([cx, cy], idx) => (
            <circle key={idx} cx={cx} cy={cy} r="5.5" fill="#030B18" stroke="#00D4FF" strokeWidth="2.2" />
          ))}
        </svg>

        {/* Bottom-Left 3D Ball-and-Stick Molecule */}
        <svg
          viewBox="0 0 220 200"
          className="chemgen-float-slow hidden md:block absolute bottom-12 left-[6%] lg:left-[12%] w-[145px] lg:w-[175px] opacity-95"
          fill="none"
        >
          <defs>
            <radialGradient id="cgBlueSphere" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#BAE6FD" />
              <stop offset="45%" stopColor="#0284C7" />
              <stop offset="100%" stopColor="#082F49" />
            </radialGradient>
            <radialGradient id="cgGreenSphere" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#DCFCE7" />
              <stop offset="48%" stopColor="#22C55E" />
              <stop offset="100%" stopColor="#052E16" />
            </radialGradient>
          </defs>
          <g stroke="#38BDF8" strokeWidth="4" strokeLinecap="round" opacity="0.78">
            <line x1="56" y1="54" x2="94" y2="96" />
            <line x1="94" y1="96" x2="152" y2="82" />
            <line x1="94" y1="96" x2="72" y2="154" />
            <line x1="152" y1="82" x2="180" y2="128" />
            <line x1="72" y1="154" x2="124" y2="164" />
          </g>
          <circle cx="56" cy="54" r="14" fill="url(#cgGreenSphere)" stroke="#86EFAC" strokeWidth="1.2" />
          <circle cx="94" cy="96" r="18" fill="url(#cgBlueSphere)" stroke="#7DD3FC" strokeWidth="1.4" />
          <circle cx="152" cy="82" r="13" fill="url(#cgBlueSphere)" stroke="#7DD3FC" strokeWidth="1.2" />
          <circle cx="72" cy="154" r="15" fill="url(#cgGreenSphere)" stroke="#86EFAC" strokeWidth="1.2" />
          <circle cx="180" cy="128" r="11" fill="url(#cgBlueSphere)" stroke="#7DD3FC" strokeWidth="1.2" />
          <circle cx="124" cy="164" r="12" fill="url(#cgGreenSphere)" stroke="#86EFAC" strokeWidth="1.2" />
        </svg>

        {/* Bottom-Right 3D Ball-and-Stick Molecule */}
        <svg
          viewBox="0 0 220 200"
          className="chemgen-float-reverse hidden md:block absolute bottom-12 right-[6%] lg:right-[12%] w-[150px] lg:w-[180px] opacity-95"
          fill="none"
        >
          <g stroke="#4ADE80" strokeWidth="4" strokeLinecap="round" opacity="0.78">
            <line x1="68" y1="76" x2="124" y2="52" />
            <line x1="124" y1="52" x2="164" y2="98" />
            <line x1="164" y1="98" x2="112" y2="146" />
            <line x1="112" y1="146" x2="68" y2="76" />
            <line x1="164" y1="98" x2="194" y2="62" />
            <line x1="68" y1="76" x2="32" y2="108" />
          </g>
          <circle cx="124" cy="52" r="14" fill="url(#cgGreenSphere)" stroke="#86EFAC" strokeWidth="1.2" />
          <circle cx="68" cy="76" r="16" fill="url(#cgGreenSphere)" stroke="#86EFAC" strokeWidth="1.4" />
          <circle cx="164" cy="98" r="17" fill="url(#cgGreenSphere)" stroke="#86EFAC" strokeWidth="1.4" />
          <circle cx="112" cy="146" r="15" fill="url(#cgBlueSphere)" stroke="#7DD3FC" strokeWidth="1.2" />
          <circle cx="194" cy="62" r="11" fill="url(#cgGreenSphere)" stroke="#86EFAC" strokeWidth="1.2" />
          <circle cx="32" cy="108" r="11" fill="url(#cgGreenSphere)" stroke="#86EFAC" strokeWidth="1.2" />
        </svg>

        {/* Bottom-Center Glowing Erlenmeyer Flask on Dark Rocky Terrain + Rising Vapor */}
        <div className="absolute inset-x-0 bottom-0 flex justify-center">
          <svg
            viewBox="0 0 1440 340"
            preserveAspectRatio="xMidYMax slice"
            className="w-full min-w-[780px] max-w-[1440px] h-[230px] sm:h-[280px] md:h-[325px]"
            fill="none"
          >
            <defs>
              <linearGradient id="cgVaporLeft" x1="0%" y1="100%" x2="25%" y2="0%">
                <stop offset="0%" stopColor="#00D4FF" stopOpacity="0.65" />
                <stop offset="55%" stopColor="#22D3EE" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#00D4FF" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="cgVaporRight" x1="100%" y1="100%" x2="70%" y2="0%">
                <stop offset="0%" stopColor="#4ADE80" stopOpacity="0.6" />
                <stop offset="55%" stopColor="#22C55E" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#4ADE80" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="cgFlaskGlassStroke" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#00D4FF" />
                <stop offset="50%" stopColor="#67E8F9" />
                <stop offset="100%" stopColor="#4ADE80" />
              </linearGradient>
              <linearGradient id="cgFlaskLiquid" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#0284C7" stopOpacity="0.88" />
                <stop offset="48%" stopColor="#06B6D4" stopOpacity="0.62" />
                <stop offset="100%" stopColor="#22C55E" stopOpacity="0.85" />
              </linearGradient>
              <radialGradient id="cgGroundGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.55" />
                <stop offset="45%" stopColor="#4ADE80" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#020617" stopOpacity="0" />
              </radialGradient>
              <filter id="cgVaporBlur" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="16" />
              </filter>
              <filter id="cgFlaskAura" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="8" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Ambient Floor Glow Under Flask */}
            <ellipse cx="720" cy="306" rx="340" ry="44" fill="url(#cgGroundGlow)" />

            {/* Rising Vapor Plumes Toward CTA Button */}
            <g className="chemgen-vapor-rise">
              <path
                d="M686 92 C664 52, 628 32, 636 -18 C648 16, 684 22, 706 72 Z"
                fill="url(#cgVaporLeft)"
              />
              <path
                d="M754 92 C778 50, 814 28, 804 -18 C792 14, 756 20, 734 72 Z"
                fill="url(#cgVaporRight)"
              />
              <path
                d="M652 248 C584 220, 520 176, 540 112 C568 158, 618 176, 670 218 Z"
                fill="url(#cgVaporLeft)"
                opacity="0.7"
              />
              <path
                d="M788 248 C856 220, 920 174, 898 108 C870 156, 820 176, 770 218 Z"
                fill="url(#cgVaporRight)"
                opacity="0.7"
              />
            </g>

            {/* Luminous Vapor Core Jet Out of Flask Neck */}
            <path
              d="M694 84 L700 8 L740 8 L746 84 Z"
              fill="url(#cgVaporLeft)"
              opacity="0.75"
            />
            <line x1="712" y1="82" x2="710" y2="12" stroke="#67E8F9" strokeWidth="2" opacity="0.65" />
            <line x1="720" y1="82" x2="720" y2="4" stroke="#E0F2FE" strokeWidth="2.5" opacity="0.75" />
            <line x1="728" y1="82" x2="730" y2="14" stroke="#86EFAC" strokeWidth="2" opacity="0.65" />

            {/* Dark Rocky Terrain Foreground & Ridges */}
            <path
              d="M0 340 L0 264 L78 246 L142 272 L218 250 L296 286 L376 266 L466 296 L568 282 L630 296 L810 296 L882 280 L976 296 L1068 262 L1158 286 L1234 252 L1318 274 L1386 244 L1440 264 L1440 340 Z"
              fill="#030711"
            />
            {/* Faceted Rock Highlights */}
            <polygon points="78,246 142,272 118,312 36,304" fill="#071324" stroke="#0E7490" strokeOpacity="0.45" strokeWidth="1.2" />
            <polygon points="218,250 296,286 244,322 174,298" fill="#061120" stroke="#06B6D4" strokeOpacity="0.35" strokeWidth="1" />
            <polygon points="1068,262 1158,286 1118,324 1022,308" fill="#06141C" stroke="#22C55E" strokeOpacity="0.42" strokeWidth="1.1" />
            <polygon points="1234,252 1318,274 1284,316 1196,296" fill="#07161B" stroke="#4ADE80" strokeOpacity="0.45" strokeWidth="1.2" />
            <polygon points="480,300 620,290 820,290 960,300 910,336 530,336" fill="#040B16" />

            {/* Glowing Erlenmeyer Flask Body */}
            <g filter="url(#cgFlaskAura)">
              {/* Glass Fill Silhouette */}
              <path
                d="M684 86 L684 140 L608 264 C598 282 610 304 632 304 L808 304 C830 304 842 282 832 264 L756 140 L756 86 Z"
                fill="rgba(4, 18, 36, 0.72)"
              />

              {/* Swirling Liquid Fill Inside Flask */}
              <path
                d="M652 192 Q686 184 720 194 T788 192 L830 264 C838 280 828 300 808 300 L632 300 C612 300 602 280 610 264 Z"
                fill="url(#cgFlaskLiquid)"
              />

              {/* Internal Glowing Molecular Network Inside Flask */}
              <g stroke="#E0F2FE" strokeWidth="1.8" opacity="0.9">
                <polygon points="720,214 744,228 744,256 720,270 696,256 696,228" fill="rgba(6, 182, 212, 0.2)" />
                <polygon points="744,228 768,242 768,268 744,282 720,270 744,256" fill="rgba(74, 222, 128, 0.16)" />
                <line x1="696" y1="228" x2="672" y2="244" />
                <line x1="720" y1="214" x2="720" y2="196" />
                <line x1="768" y1="242" x2="790" y2="232" />
                <line x1="696" y1="256" x2="674" y2="274" />
              </g>
              {[
                [720, 214],
                [744, 228],
                [744, 256],
                [720, 270],
                [696, 256],
                [696, 228],
                [768, 242],
                [768, 268],
                [672, 244],
                [790, 232],
                [674, 274],
              ].map(([cx, cy], i) => (
                <circle key={i} cx={cx} cy={cy} r="3.2" fill="#FFFFFF" stroke="#22D3EE" strokeWidth="1.2" />
              ))}

              {/* Sparkling Micro-Bubbles */}
              <circle cx="678" cy="212" r="2.2" fill="#BAE6FD" opacity="0.85" />
              <circle cx="754" cy="204" r="2.6" fill="#BBF7D0" opacity="0.85" />
              <circle cx="710" cy="174" r="1.8" fill="#E0F2FE" opacity="0.75" />
              <circle cx="732" cy="158" r="2" fill="#86EFAC" opacity="0.8" />

              {/* Crisp Outer Flask Glass Outline & Neck Rim */}
              <path
                d="M684 86 L684 140 L608 264 C598 282 610 304 632 304 L808 304 C830 304 842 282 832 264 L756 140 L756 86"
                stroke="url(#cgFlaskGlassStroke)"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Specular Glass Highlight Along Left Edge */}
              <path
                d="M694 144 L628 258 C623 268 628 284 640 288"
                stroke="#BAE6FD"
                strokeOpacity="0.65"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              {/* Lip of Erlenmeyer Flask */}
              <rect
                x="676"
                y="78"
                width="88"
                height="11"
                rx="5.5"
                fill="rgba(8, 26, 48, 0.9)"
                stroke="url(#cgFlaskGlassStroke)"
                strokeWidth="2.8"
              />
            </g>
          </svg>
        </div>
      </div>

      {/* Top Navigation Bar: DNA-Helix Flask Logo (Left) + User Profile Icon (Right) */}
      <header className="relative z-20 w-full max-w-[1440px] mx-auto px-5 sm:px-10 pt-5 sm:pt-7 flex items-center justify-between">
        {/* Brand Lockup */}
        <div className="flex items-center gap-3.5">
          <div className="relative w-12 h-12 sm:w-14 sm:h-14 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 64 64" className="w-full h-full" fill="none" aria-hidden="true">
              <defs>
                <linearGradient id="cgLogoStroke" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#00D4FF" />
                  <stop offset="50%" stopColor="#22D3EE" />
                  <stop offset="100%" stopColor="#4ADE80" />
                </linearGradient>
                <linearGradient id="cgLogoLiquid" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#0284C7" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="#22C55E" stopOpacity="0.55" />
                </linearGradient>
              </defs>
              {/* Flask Body */}
              <path
                d="M25 10 H39 V22 L52 46 C54 50 51 55 46 55 H18 C13 55 10 50 12 46 L25 22 V10 Z"
                fill="url(#cgLogoLiquid)"
                stroke="url(#cgLogoStroke)"
                strokeWidth="2.6"
                strokeLinejoin="round"
              />
              {/* Flask Rim */}
              <rect
                x="22"
                y="7"
                width="20"
                height="4.5"
                rx="2.2"
                fill="#061426"
                stroke="url(#cgLogoStroke)"
                strokeWidth="2"
              />
              {/* DNA Double Helix Inside Flask */}
              <path
                d="M27 24 C37 29, 27 35, 37 40 C31 44, 27 47, 36 51"
                stroke="#E0F2FE"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
              <path
                d="M37 24 C27 29, 37 35, 27 40 C33 44, 37 47, 28 51"
                stroke="#4ADE80"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
              {/* DNA Base Pair Rungs */}
              <line x1="28" y1="27" x2="36" y2="27" stroke="#A5F3FC" strokeWidth="1.5" strokeLinecap="round" />
              <line x1="28" y1="35" x2="36" y2="35" stroke="#86EFAC" strokeWidth="1.5" strokeLinecap="round" />
              <line x1="28" y1="43" x2="36" y2="43" stroke="#A5F3FC" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </div>

          <div className="leading-none">
            <div className="font-display font-bold text-xl sm:text-2xl tracking-[-0.02em] text-white">
              ChemGen <span className="text-[#4ADE80]">AI</span>
            </div>
            <div className="mt-1 text-[9px] sm:text-[10px] font-medium tracking-[0.22em] text-slate-300 uppercase">
              DISCOVER &bull; DESIGN &bull; INNOVATE
            </div>
          </div>
        </div>

        {/* Navigation Back/Forward + User Profile Icon Button */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="inline-flex items-center rounded-full border border-slate-300/35 bg-[#071122]/80 p-1 shadow-[0_0_14px_rgba(34,211,238,0.16)]">
            <button
              type="button"
              onClick={onGoBack}
              disabled={!canGoBack}
              aria-label="Go back to previous page"
              title="Back"
              className="w-8 h-8 rounded-full flex items-center justify-center text-white hover:bg-cyan-500/20 hover:text-[#22D3EE] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onGoForward}
              disabled={!canGoForward}
              aria-label="Go forward to next page"
              title="Forward"
              className="w-8 h-8 rounded-full flex items-center justify-center text-white hover:bg-cyan-500/20 hover:text-[#4ADE80] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="relative" ref={profileContainerRef}>
            <button
              ref={profileBtnRef}
              type="button"
              onClick={() => setProfileOpen((prev) => !prev)}
              aria-label="Researcher Profile and Workspace Menu"
              aria-expanded={profileOpen}
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center border border-slate-200/85 bg-[#071122]/80 text-white hover:border-[#22D3EE] hover:text-[#22D3EE] shadow-[0_0_16px_rgba(34,211,238,0.22)] cursor-pointer transition-colors"
            >
              <User className="w-5 h-5" />
            </button>

          {profileOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2.5 w-64 rounded-2xl border border-cyan-500/35 bg-[#071122]/95 backdrop-blur-xl shadow-[0_16px_42px_rgba(0,0,0,0.65)] p-2 text-slate-100 z-30"
            >
              <div className="px-3 py-2 border-b border-slate-800">
                <div className="text-xs font-display font-bold text-white">
                  ChemGen AI Workbench
                </div>
                <div className="text-[11px] text-cyan-300/85 mt-0.5">
                  {targetCount} Curated Targets &bull; {recentCount} Saved Runs
                </div>
              </div>

              <div className="py-1.5 space-y-1 text-xs">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setProfileOpen(false);
                    onNavigateTab('discovery');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-cyan-500/15 text-left text-slate-100 cursor-pointer"
                >
                  <Compass className="w-4 h-4 text-[#22D3EE]" />
                  <span>Open Discovery Workbench</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setProfileOpen(false);
                    onNavigateTab('research');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-cyan-500/15 text-left text-slate-100 cursor-pointer"
                >
                  <Search className="w-4 h-4 text-[#4ADE80]" />
                  <span>Deep Research Agent</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setProfileOpen(false);
                    onNavigateTab('recent');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-cyan-500/15 text-left text-slate-100 cursor-pointer"
                >
                  <Clock className="w-4 h-4 text-sky-300" />
                  <span>Recent Runs ({recentCount})</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setProfileOpen(false);
                    if (profileBtnRef.current) {
                      onOpenPrivacy(profileBtnRef.current);
                    }
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-cyan-500/15 text-left text-slate-200 cursor-pointer"
                >
                  <Shield className="w-4 h-4 text-emerald-400" />
                  <span>Privacy &amp; Storage Settings</span>
                </button>
              </div>
            </div>
          )}
          </div>
        </div>
      </header>

      {/* Center Hero Headline & Prominent Neon CTA */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-5 pb-36 sm:pb-44 pt-4">
        <div className="max-w-3xl mx-auto flex flex-col items-center">
          <h1 className="font-display font-bold text-4xl sm:text-5xl md:text-[58px] leading-[1.08] tracking-[-0.025em] text-balance drop-shadow-[0_6px_28px_rgba(0,0,0,0.75)]">
            <span className="block font-medium text-white text-[0.72em] tracking-[-0.015em] mb-1">
              Generative AI for
            </span>
            <span className="block chemgen-headline-gradient">
              Chemical Compound
            </span>
            <span className="block text-white mt-0.5">
              Discovery
            </span>
          </h1>

          {/* Glowing Cyan-to-Green Accent Bar */}
          <div className="mt-4 sm:mt-5 w-48 sm:w-64 h-[2.5px] rounded-full chemgen-accent-rule" />

          {/* Prominent Neon-Outlined Launch Button */}
          <div className="mt-8 sm:mt-10">
            <button
              type="button"
              onClick={handleLaunchClick}
              className="chemgen-cta-btn group inline-flex items-center gap-4 sm:gap-5 px-7 sm:px-9 py-3.5 sm:py-4 rounded-full text-base sm:text-lg font-display font-semibold tracking-tight cursor-pointer"
            >
              <Play className="w-5 h-5 text-white fill-white shrink-0" />
              <span>Let&apos;s Run Discovery</span>
              <span className="inline-flex items-center text-[#4ADE80] transition-transform duration-150 group-hover:translate-x-1">
                <ArrowRight className="w-5 h-5" />
              </span>
            </button>
          </div>
        </div>
      </main>

      {/* Returning / Backward-Navigation Choice Dialog */}
      {sessionPromptOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md"
          onClick={() => setSessionPromptOpen(false)}
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="session-choice-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-cyan-400/45 bg-[#071326]/95 shadow-[0_24px_64px_rgba(0,0,0,0.75)] p-6 text-left space-y-5 text-slate-100"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="text-[11px] font-mono uppercase tracking-widest text-[#22D3EE]">
                  Welcome Back
                </div>
                <h2 id="session-choice-title" className="text-lg font-display font-bold text-white">
                  Start New Discovery or Continue?
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSessionPromptOpen(false)}
                aria-label="Close dialog"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              You returned to the home page. Choose whether to start a new discovery session or continue with your previously entered data in Recent.
            </p>

            <div className="grid grid-cols-1 gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setSessionPromptOpen(false);
                  onStartNewDiscovery();
                }}
                className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl border border-cyan-400/60 bg-cyan-500/15 hover:bg-cyan-500/25 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <RotateCcw className="w-4 h-4 text-[#22D3EE] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-white">New Discovery</div>
                    <div className="text-xs text-slate-300 mt-0.5">
                      Start the app fresh with clean default parameters.
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#22D3EE] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setSessionPromptOpen(false);
                  onContinueDiscovery();
                }}
                className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl border border-emerald-400/55 bg-emerald-500/15 hover:bg-emerald-500/25 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <Clock className="w-4 h-4 text-[#4ADE80] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-white">Continue Discovery</div>
                    <div className="text-xs text-slate-300 mt-0.5">
                      Open your previously entered data and go to Recent.
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#4ADE80] shrink-0" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Spacer Reserved for the Centered Flask & Rocky Terrain */}
      <div className="h-12 sm:h-16 pointer-events-none" aria-hidden="true" />
    </div>
  );
};
