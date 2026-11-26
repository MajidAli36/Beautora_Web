import * as React from "react"

const MOBILE_BREAKPOINT = 768

/**
 * SSR-safe mobile detection.
 * Always starts as `false` on server + first client paint (matches desktop
 * sidebar HTML), then updates after mount — avoids hydration mismatches.
 */
export function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState(false)

  React.useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
    const onChange = () => {
      setIsMobile(window.innerWidth < MOBILE_BREAKPOINT)
    }
    onChange()
    mql.addEventListener("change", onChange)
    return () => mql.removeEventListener("change", onChange)
  }, [])

  return isMobile
}
