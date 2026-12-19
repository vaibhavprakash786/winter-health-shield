import { Link } from 'react-router-dom'

export default function Brand() {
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
