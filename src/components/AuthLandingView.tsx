import { useState } from 'react';
import { ArrowRight, CheckCircle2, Router, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { formatCurrency, formatSpeed } from '../lib/billing.ts';

const GATEWAY_IMAGE_PATH = '/src/assets/images/gateway_fiber_ont_1797239049721.jpg';

export function AuthLandingView() {
  const { packages, signIn, authError } = useAuth();
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            InternoNet
          </a>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600">
            <a
              href="#plans"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Fiber Plans
            </a>
            <a
              href="#telemetry"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Usage Telemetry
            </a>
            <a
              href="#billing"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Pro-Rata Billing
            </a>
            <a
              href="#support"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Fault Desk
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => void signIn()}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              Sign in with Google
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-6 pt-12 pb-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-between py-2">
              <div>
                <p className="text-xs font-medium tracking-wide text-blue-700 mb-3">
                  Full-Fiber Subscriber &amp; NOC Operations Portal
                </p>
                <h1 className="font-display text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-[1.1] max-w-2xl mb-5">
                  Manage your fiber plan, daily telemetry, and service tickets in one workspace.
                </h1>
                <p className="text-base text-slate-600 leading-relaxed max-w-xl mb-8">
                  Inspect 30-day upload and download throughput, switch broadband packages mid-month with instant pro-rata credit calculations, settle itemized VAT statements, and track NOC fault resolution live.
                </p>

                {authError && (
                  <div className="mb-6 p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                    {authError}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => void signIn()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                  >
                    Access Subscriber Portal
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <a
                    href="#plans"
                    className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    Compare Fiber Tiers
                  </a>
                </div>
              </div>

              <div className="mt-10 pt-6 border-t border-slate-200 grid grid-cols-3 gap-6">
                <div>
                  <div className="font-mono tabular-nums text-xl font-semibold text-slate-900">
                    99.99%
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Core XGS-PON availability
                  </div>
                </div>
                <div>
                  <div className="font-mono tabular-nums text-xl font-semibold text-slate-900">
                    2.5 Gbps
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Symmetric business throughput
                  </div>
                </div>
                <div>
                  <div className="font-mono tabular-nums text-xl font-semibold text-slate-900">
                    4.8 ms
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Median UK peering latency
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="h-full min-h-[340px] bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
                <div className="relative flex-1 bg-slate-100 min-h-[260px]">
                  {!imgFailed ? (
                    <img
                      src={GATEWAY_IMAGE_PATH}
                      alt="InternoNet Wi-Fi 7 Fiber Optical Network Terminal"
                      referrerPolicy="no-referrer"
                      onError={() => setImgFailed(true)}
                      className="w-full h-full lg:h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-8 bg-slate-100 text-slate-500">
                      <Router className="w-10 h-10 mb-2 text-slate-400" />
                      <span className="text-sm font-medium">
                        InternoNet Wi-Fi 7 Fiber ONT
                      </span>
                    </div>
                  )}
                </div>
                <div className="p-5 border-t border-slate-200 bg-white flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      InternoNet Pro Wi-Fi 7 ONT
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      XGS-PON 10G optical uplink · Zero-touch provisioning
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-xs font-medium text-emerald-700">
                    Included
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Capability Summary Strip */}
        <section className="max-w-7xl mx-auto px-6 py-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div id="telemetry" className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="text-xs font-medium text-slate-500 mb-2">
                01. Daily Usage Telemetry
              </div>
              <h2 className="font-display text-lg font-semibold text-slate-900 mb-2">
                Granular bandwidth &amp; latency logs
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Track daily download/upload gigabytes, peak line rates, and round-trip latency with interactive charts and sortable usage history.
              </p>
            </div>

            <div id="billing" className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="text-xs font-medium text-slate-500 mb-2">
                02. Pro-Rata Plan Engine
              </div>
              <h2 className="font-display text-lg font-semibold text-slate-900 mb-2">
                Exact mid-month credit &amp; billing math
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Upgrade or downgrade any day of the cycle. Unused days on your prior tier are credited automatically against the new package rate.
              </p>
            </div>

            <div id="support" className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="text-xs font-medium text-slate-500 mb-2">
                03. NOC Fault Workflow
              </div>
              <h2 className="font-display text-lg font-semibold text-slate-900 mb-2">
                Direct escalation to network engineers
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Log hardware, speed, or routing incidents with line telemetry attached and follow status from Open to In Progress to Resolved.
              </p>
            </div>
          </div>
        </section>

        {/* Broadband Packages Catalog */}
        <section id="plans" className="max-w-7xl mx-auto px-6 py-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900">
                Available Fiber Packages
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                All plans support instant mid-cycle switching inside the customer portal.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              <span>Prices exclude 20% VAT · 30-day rolling contracts</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {packages.map((pkg) => (
              <div
                key={pkg.id}
                className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-2">
                    <span className="font-mono">{pkg.code}</span>
                    <span>{pkg.tier === 'business' ? 'Business' : 'Residential'}</span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-slate-900 mb-2">
                    {pkg.name}
                  </h3>
                  <div className="flex items-baseline gap-1 mb-4">
                    <span className="font-mono tabular-nums text-2xl font-bold text-slate-900">
                      {formatCurrency(pkg.monthlyPrice)}
                    </span>
                    <span className="text-xs text-slate-500">/ month</span>
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed mb-5">
                    {pkg.description}
                  </p>
                </div>

                <div className="pt-4 border-t border-slate-100 space-y-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Download / Upload</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {formatSpeed(pkg.downloadMbps)} / {formatSpeed(pkg.uploadMbps)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Monthly Data</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {pkg.dataCapGb === 0 ? 'Unlimited' : `${pkg.dataCapGb} GB`}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Target SLA</span>
                    <span className="font-medium text-emerald-700">{pkg.slaTarget}</span>
                  </div>
                  <div className="flex items-center gap-1.5 pt-2 text-slate-600">
                    <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span className="truncate">{pkg.hardwareIncluded}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="bg-white border-t border-slate-200 mt-8">
        <div className="max-w-7xl mx-auto px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <span>InternoNet Fiber Networks Ltd · Subscriber &amp; NOC Portal</span>
          <span>Manchester · Leeds · Liverpool · Sheffield</span>
        </div>
      </footer>
    </div>
  );
}
