import { Component, type ReactNode } from 'react'

/** Shown instead of a blank page if the app crashes or part of it can't be downloaded. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main role="alert" className="p-8">
        <h1 className="text-title font-semibold font-stretch-expanded">This page stopped working</h1>
        <p className="mt-2">Reload it to try again.</p>
      </main>
    )
  }
}
