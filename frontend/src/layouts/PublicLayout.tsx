import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Menu, Phone, X } from 'lucide-react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { useAccount } from '../AccountProvider'

function Brand() {
  return (
    <Link className="inline-flex min-h-12 items-center gap-2 text-lg font-bold tracking-tight sm:text-xl xl:text-2xl" to="/">
      <svg aria-hidden="true" width="40" height="44" viewBox="0 0 40 44">
        <path fill="#14559a" d="M20 1 38 8v12Q38 34 20 43 2 34 2 20V8Z"/>
        <path fill="#008578" d="M20 1 38 8v12Q38 34 20 43Z"/>
        <path fill="white" d="M20 32 10 22C3 13 15 8 20 15 25 8 37 13 30 22Z"/>
        <path fill="none" stroke="#14559a" strokeWidth="2" d="M8 21h8l2-4 3 8 2-4h9"/>
      </svg>
      Winter Heart Shield
    </Link>
  )
}

function SectionLinks() {
  return <>
    <Link to="/">Home</Link>
    <Link to="/#features">Features</Link>
    <Link to="/#how-it-works">How it works</Link>
  </>
}

function Navbar() {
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
        <button ref={toggle} aria-controls="public-menu" aria-expanded={open}
          className="control lg:hidden" onClick={() => setOpen(!open)}>
          {open ? <X aria-hidden /> : <Menu aria-hidden />} Menu
        </button>
        <nav id="public-menu" aria-label="Main" onClick={() => setOpen(false)}
          className={`links w-full flex-col font-semibold lg:flex lg:w-auto lg:flex-row lg:items-center lg:gap-4 xl:gap-8 ${open ? 'flex' : 'hidden'}`}>
          <SectionLinks />
          {session ? <>
            <Link to="/dashboard">Dashboard</Link>
            <Link to="/profile">Profile</Link>
            <button className="control text-ocean underline" onClick={logout}>Log out</button>
          </> : <>
            <Link className="xl:ml-5" to="/login">Log in</Link>
            <Link className="primary" to="/register">Get started <ArrowRight aria-hidden size={20}/></Link>
          </>}
        </nav>
        <a className="control bg-red-50 text-emergency hover:underline max-lg:order-first max-lg:w-full max-lg:justify-center"
          href="tel:112" aria-label="India emergency, call 112">
          <Phone aria-hidden size={19}/> <span className="lg:hidden xl:inline">Emergency</span>112
        </a>
      </div>
    </header>
  )
}

function Footer() {
  return (
    <footer className="bg-navy py-12 text-white">
      <div className="wrap">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <Brand />
          <nav className="links flex flex-wrap gap-x-6" aria-label="Footer"><SectionLinks /></nav>
          <a className="control bg-white text-emergency hover:underline" href="tel:112">
            <Phone aria-hidden size={20}/> India emergency · 112
          </a>
        </div>
        <p className="mt-6 border-t border-white/30 pt-6">Winter Heart Shield · Environmental awareness</p>
        <p className="mt-2 text-blue-100">Medical disclaimer — This project does not diagnose medical conditions
          or replace professional care. An advisory cannot confirm medical safety. In an emergency, call immediately.
          Do not wait for an alert.</p>
      </div>
    </footer>
  )
}

export default function PublicLayout() {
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
    <a className="sr-only focus:not-sr-only focus:bg-white" href="#content">Skip to content</a>
    <Navbar key={location.key} />
    <main id="content" tabIndex={-1} className={location.pathname === '/' ? '' : 'wrap min-h-[55vh] py-6 lg:py-16'}>
      <Outlet />
    </main>
    <Footer />
  </>
}
