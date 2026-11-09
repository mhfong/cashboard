import { useState } from "react"
import { useLedger } from "@/components/ledger/ledger-state.tsx"
import { PageHeading } from "@/components/ledger/PageTitle.tsx"
import { Button } from "@/components/ui/button.tsx"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card.tsx"
import { Input } from "@/components/ui/input.tsx"
import { Label } from "@/components/ui/label.tsx"
import { Separator } from "@/components/ui/separator.tsx"
import { Switch } from "@/components/ui/switch.tsx"

export function SettingsPage() {
  const { displayName, setDisplayName } = useLedger()
  const [emailSummaries, setEmailSummaries] = useState(true)
  const [statementReady, setStatementReady] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  return (
    <section className="max-w-2xl">
      <PageHeading
        title="Settings"
        detail="Preview preferences stay in memory for this tab. No profile is saved."
      />
      <Card className="ledger-card ring-0">
        <CardHeader>
          <CardTitle className="text-white">Profile</CardTitle>
          <CardDescription>
            The sample greeting uses the name from the approved mock.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="display-name">Display name</Label>
            <Input
              id="display-name"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              className="h-11 rounded-xl border-white/10 bg-black/25"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="currency">Currency</Label>
            <Input
              id="currency"
              value="HKD"
              readOnly
              className="h-11 rounded-xl border-white/10 bg-black/25"
            />
          </div>
          <Separator className="bg-white/8" />
          <div className="flex items-center justify-between gap-4">
            <div>
              <Label htmlFor="email-summaries">Email summaries</Label>
              <p className="mt-1 text-sm text-muted-foreground">
                Sample toggle. No email is sent.
              </p>
            </div>
            <Switch
              id="email-summaries"
              checked={emailSummaries}
              onCheckedChange={setEmailSummaries}
              aria-label="Email summaries"
            />
          </div>
          <div className="flex items-center justify-between gap-4">
            <div>
              <Label htmlFor="statement-ready">Statement ready</Label>
              <p className="mt-1 text-sm text-muted-foreground">
                Sample toggle for a future notification.
              </p>
            </div>
            <Switch
              id="statement-ready"
              checked={statementReady}
              onCheckedChange={setStatementReady}
              aria-label="Statement ready"
            />
          </div>
          <Separator className="bg-white/8" />
          <div>
            <p className="text-sm font-medium text-white">Appearance</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Quantix dark is the only theme in this preview.
            </p>
          </div>
          <Button
            type="button"
            className="ledger-glow"
            onClick={() =>
              setNotice(
                "Saved for this preview session only. Nothing was sent."
              )
            }
          >
            Save preferences
          </Button>
          {notice ? (
            <p role="status" className="text-sm text-muted-foreground">
              {notice}
            </p>
          ) : null}
        </CardContent>
      </Card>
    </section>
  )
}
