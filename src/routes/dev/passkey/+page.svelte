<script lang="ts">
  import { startAuthentication, startRegistration } from "@simplewebauthn/browser"
  import { Button, Card, CardActions, CardContent, CardHeader } from "opui-css/svelte"

  let log = $state<string[]>([])

  async function call(step: string, response?: unknown): Promise<any> {
    const res = await fetch("/dev/passkey", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ step, response }),
    })
    if (!res.ok) throw new Error(`${step}: ${res.status} ${await res.text()}`)
    return res.json()
  }

  async function register() {
    try {
      const optionsJSON = await call("register-options")
      const result = await call("register-verify", await startRegistration({ optionsJSON }))
      log.push(`register: ${JSON.stringify(result)}`)
    } catch (e) {
      log.push(`register failed: ${e}`)
    }
  }

  async function login() {
    try {
      const optionsJSON = await call("login-options")
      const result = await call("login-verify", await startAuthentication({ optionsJSON }))
      log.push(`login: ${JSON.stringify(result)}`)
    } catch (e) {
      log.push(`login failed: ${e}`)
    }
  }
</script>

<main class="fh-page">
  <Card variant="outlined" class="fh-hero">
    <CardHeader><h1>Passkey spike</h1></CardHeader>
    <CardContent>
      <ol id="log">
        {#each log as line, i (i)}<li>{line}</li>{/each}
      </ol>
    </CardContent>
    <CardActions>
      <Button id="register" variant="filled" color="primary" onclick={register}>Register</Button>
      <Button id="login" variant="outlined" onclick={login}>Log in</Button>
    </CardActions>
  </Card>
</main>
