import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from './AuthContext'
import {
  clearTourClassId, hasTourBeenAutoShown, markTourAutoShown, markTourCompleted, setTourClassId,
  DESKTOP_TOUR_STEPS, TOUR_STEPS, usesPhoneReader, type TourStepDef,
} from '../lib/tour'
import TourGuide from './TourGuide'

const TourContext = createContext({ isActive: false, currentStep: -1, startTour: () => {} })

function subscribeToSize(update: () => void) {
  window.addEventListener('resize', update)
  return () => window.removeEventListener('resize', update)
}

function currentSteps() {
  return usesPhoneReader(window.innerWidth, window.innerHeight) ? TOUR_STEPS : DESKTOP_TOUR_STEPS
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTour() {
  return useContext(TourContext)
}

export function TourProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { user } = useAuth()
  const steps = useSyncExternalStore(subscribeToSize, currentSteps)
  const [run, setRun] = useState<{ owner: string, step: TourStepDef, session?: string }>()
  const active = run && run.owner === user?.id ? run : undefined
  // Keep the same lesson on resize. Sheet-only steps map to the next inline control.
  const current = active && steps === DESKTOP_TOUR_STEPS && active.step.phoneOnly
    ? TOUR_STEPS.slice(TOUR_STEPS.indexOf(active.step)).find(step => !step.phoneOnly)
    : active?.step
  const index = current ? steps.indexOf(current) : -1

  const startTour = useCallback(() => {
    if (!user) return
    markTourAutoShown(user.id)
    setRun({ owner: user.id, step: TOUR_STEPS[0] })
    if (pathname !== '/') navigate('/')
  }, [navigate, pathname, user])

  useEffect(() => {
    if (!user || active || pathname !== '/' || hasTourBeenAutoShown(user.id)) return
    const timer = window.setTimeout(startTour, 250)
    return () => window.clearTimeout(timer)
  }, [active, pathname, startTour, user])

  function move(index: number, session = active?.session) {
    if (!active) return
    const step = steps[index]
    if (!step) {
      document.querySelector<HTMLButtonElement>('[data-tour="close-add-contact-dialog"]')?.click()
      markTourCompleted(active.owner)
      clearTourClassId(active.owner)
      setRun(undefined)
      if (pathname !== '/') navigate('/', { replace: true })
      return
    }
    if (session && !active.session) setTourClassId(session, active.owner)
    const path = step.screen === 'dashboard' ? '/' :
      step.screen === 'classroom' ? `/sessions/${session}` : `/${step.screen}`
    setRun({ owner: active.owner, step, session })
    // New Session owns its ?new=1 transition. Let it open and clear the query.
    if (step.screen !== 'sessions' && window.location.pathname !== path) navigate(path, { replace: true })
  }

  return <TourContext.Provider value={{ isActive: !!active, currentStep: index, startTour }}>
    {children}
    {active && <TourGuide key={index} steps={steps} index={index} session={active.session} move={move} />}
  </TourContext.Provider>
}
