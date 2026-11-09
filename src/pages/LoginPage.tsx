import { motion, useReducedMotion } from "framer-motion"
import { type FormEvent } from "react"
import { useNavigate } from "react-router"
import { Logo } from "@/components/brand/Logo.tsx"
import { PageTitle } from "@/components/ledger/PageTitle.tsx"
import { Button } from "@/components/ui/button.tsx"
import { Input } from "@/components/ui/input.tsx"
import { Label } from "@/components/ui/label.tsx"

export function LoginPage() {
  const navigate = useNavigate()
  const reduce = useReducedMotion()

  function enterPreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    navigate("/dashboard")
  }

  return (
    <div className="flex min-h-svh items-center justify-center px-4 py-12">
      <PageTitle title="Sign in" />
      <motion.div
        className="ledger-card w-full max-w-[440px] p-8"
        initial={reduce ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
      >
        <div>
          <Logo />
          <h1 className="mt-8 text-[1.85rem] leading-tight font-medium tracking-tight text-white">
            Welcome back
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Sign in to Ledger. This screen is visual only and does not
            authenticate.
          </p>
          <form className="mt-6 space-y-4" noValidate onSubmit={enterPreview}>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="off"
                placeholder="name@example.com"
                className="h-11 rounded-xl border-white/10 bg-black/25"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                autoComplete="off"
                placeholder="Password"
                className="h-11 rounded-xl border-white/10 bg-black/25"
              />
            </div>
            <Button type="submit" className="ledger-glow mt-2 w-full">
              Enter Ledger
            </Button>
          </form>
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            Nothing you type is stored or sent. Continue to browse the sample
            ledger.
          </p>
        </div>
      </motion.div>
    </div>
  )
}
