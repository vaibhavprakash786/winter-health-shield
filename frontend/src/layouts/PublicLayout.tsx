import { useLanguage } from '../language'
import LanguageSelector from './LanguageSelector'
import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Menu, Phone, X } from 'lucide-react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import Brand from './Brand'
import { useAccount } from '../AccountProvider'

function SectionLinks() {
  const { t } = useLanguage()
  return <>
    <Link to="/">{t("Home")}</Link>
    <Link to="/#features">{t("Features")}</Link>
    <Link to="/#how-it-works">{t("How it works")}</Link>
  </>
}

function Navbar() {
  const { t } = useLanguage()
  const { session, logout } = useAccount()
  const [open, setOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  return (
    <header className="bg-white" onKeyDown={event => {
      if (event.key === 'Escape' && open) {
        setOpen(false)
        toggle.current?.focus()
      }
    }}>
      <div className="wrap flex flex-wrap items-center justify-between gap-2 py-4">
        <Brand />
        <LanguageSelector />
        <button ref={toggle} aria-controls="public-menu" aria-expanded={open}
          className="control lg:hidden" onClick={() => setOpen(!open)}>
          {open ? <X aria-hidden /> : <Menu aria-hidden />} {t("Menu")}
        </button>
        <nav id="public-menu" aria-label={t("Main")} onClick={() => setOpen(false)}
          className={`links w-full flex-col font-semibold lg:flex lg:w-auto lg:flex-row lg:items-center lg:gap-4 xl:gap-8 ${open ? 'flex' : 'hidden'}`}>
          <SectionLinks />
          {session ? <>
            <Link to="/dashboard">{t("Dashboard")}</Link>
            <Link to="/profile">{t("Profile")}</Link>
            <button className="control text-ocean underline" onClick={logout}>{t("Log out")}</button>
          </> : <>
            <Link className="xl:ml-5" to="/login">{t("Log in")}</Link>
            <Link className="primary" to="/register">{t("Get started")} <ArrowRight aria-hidden size={20}/></Link>
          </>}
        </nav>
        <a className="control bg-red-50 text-emergency hover:underline max-lg:order-first max-lg:w-full max-lg:justify-center"
          href="tel:112" aria-label={t("India emergency, call 112")}>
          <Phone aria-hidden size={19}/> <span className="lg:hidden xl:inline">{t("Emergency")}</span>112
        </a>
      </div>
    </header>
  )
}

function Footer() {
  const { t } = useLanguage()
  return (
    <footer className="bg-navy py-12 text-white">
      <div className="wrap">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <Brand />
          <nav className="links flex flex-wrap gap-x-6" aria-label={t("Footer")}>
            <SectionLinks />
            <Link to="/education">{t("Preventive education")}</Link>
            <Link to="/privacy">{t("Privacy and limitations")}</Link>
            <Link to="/emergency">{t("Emergency assistance")}</Link>
          </nav>
          <a className="control bg-white text-emergency hover:underline" href="tel:112">
            <Phone aria-hidden size={20}/> {t("India emergency · 112")}
          </a>
        </div>
        <p className="mt-6 border-t border-white/30 pt-6">{t("Winter Heart Shield · Environmental awareness")}</p>
        <p className="mt-2 text-blue-100">{t("Medical disclaimer — This project does not diagnose medical conditions or replace professional care. An advisory cannot confirm medical safety. In an emergency, call immediately. Do not wait for an alert.")}</p>
      </div>
    </footer>
  )
}

export default function PublicLayout() {
  const { t } = useLanguage()
  const location = useLocation()
  useEffect(() => {
    const target = document.getElementById(location.hash.slice(1))
    if (target) {
      target.focus({ preventScroll: true })
      target.scrollIntoView()
    } else {
      window.scrollTo(0, 0)
    }
  }, [location])
  return <>
    <a className="sr-only focus:not-sr-only focus:bg-white" href="#content">{t("Skip to content")}</a>
    <Navbar key={location.key} />
    <main id="content" tabIndex={-1} className={location.pathname === '/' ? '' : 'wrap min-h-[55vh] py-6 lg:py-16'}>
      <Outlet />
    </main>
    <Footer />
  </>
}
