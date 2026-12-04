import { Component, type ReactNode } from 'react'

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? <CrashMessage /> : this.props.children
  }
}

/** Shown instead of a blank page if the app crashes or part of it can't be downloaded. */
export const CrashMessage = () => (
  <main role="alert" className="p-8">
    <h1 className="text-title font-extrabold">This page stopped working</h1>
    <p className="mt-2">Reload it to try again.</p>
  </main>
)
