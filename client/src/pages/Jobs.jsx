import { Link } from 'react-router-dom';
import {
  Briefcase,
  Users,
  Rocket,
  BookOpen,
  Compass,
  Sparkles,
  ArrowRight,
  Clock,
} from 'lucide-react';

export default function Jobs() {
  const milestones = [
    {
      icon: Users,
      title: 'Growing a Strong Student Audience First',
      description:
        'Real recruiters and verified internship programs partner with platforms that have a large, active student community. We are focused on building that real student base first — no fake or scraped job listings.',
    },
    {
      icon: Compass,
      title: 'Prepare with Career Roadmaps & Notes',
      description:
        'Use our 24 interactive engineering roadmaps, unit-wise semester notes, and GATE practice arena right now so your fundamentals are interview-ready when hiring launches.',
    },
    {
      icon: Rocket,
      title: 'Ship Real Projects in BuildTogether',
      description:
        'Team up with fellow students to build genuine portfolio projects today — real shipped work will make you stand out the moment our Jobs & Internships Portal opens.',
    },
  ];

  return (
    <div className="max-w-4xl mx-auto py-8 sm:py-12 px-2">
      <div className="relative overflow-hidden rounded-[2rem] border border-amber-200/80 dark:border-amber-900/50 bg-white/95 dark:bg-slate-900/95 p-6 sm:p-10 lg:p-12 shadow-xl">
        {/* Warm top accent bar */}
        <div className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-amber-500 via-orange-500 to-emerald-500" />

        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/80 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/50 px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300 mb-5">
            <Clock size={14} />
            <span>Launching When Our Community Grows</span>
          </div>

          <div className="flex items-center gap-3.5 mb-4">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-md shrink-0">
              <Briefcase size={24} />
            </div>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-slate-900 dark:text-white leading-tight">
              Jobs &amp; Internships Portal
            </h1>
          </div>

          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed mt-3">
            We have intentionally paused the Job Portal for now so we can focus 100% on perfecting our core student learning experience.{' '}
            <strong className="text-slate-900 dark:text-white">
              Once we have a big, active student audience on NOTESX, we will launch this portal
            </strong>{' '}
            with genuine, direct recruiter openings, campus hiring drives, and verified internship opportunities.
          </p>
        </div>

        {/* Why & What to Do Now */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-8">
          {milestones.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-5 flex flex-col gap-2.5"
              >
                <span className="w-9 h-9 rounded-xl bg-amber-100/90 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 flex items-center justify-center">
                  <Icon size={18} />
                </span>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {item.title}
                </h2>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>

        {/* Active Destinations CTA */}
        <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
          <Link
            to="/notes"
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 text-xs sm:text-sm font-bold shadow-sm transition"
          >
            <BookOpen size={16} />
            <span>Explore Course Notes</span>
            <ArrowRight size={15} />
          </Link>
          <Link
            to="/roadmaps"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-750 text-slate-800 dark:text-slate-200 px-5 py-2.5 text-xs sm:text-sm font-bold transition"
          >
            <Compass size={16} className="text-amber-600" />
            <span>Career Roadmaps</span>
          </Link>
          <Link
            to="/build-together"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-750 text-slate-800 dark:text-slate-200 px-5 py-2.5 text-xs sm:text-sm font-bold transition"
          >
            <Sparkles size={16} className="text-emerald-600" />
            <span>BuildTogether Projects</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
