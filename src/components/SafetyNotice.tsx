export function SafetyNotice() {
  return (
    <footer className="mt-10 border-t border-[#1E232C] bg-[#0B0D10]">
      <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6">
        <p className="text-xs leading-relaxed text-[#7D8594]">
          <span className="font-semibold text-[#A3ABB8]">Safety Advisory: </span>
          SiteGuard AI is a software prototype demonstration, not a certified vehicle safety
          system. Detection accuracy is not guaranteed, and the absence of an alert never confirms
          a clear path. The emergency buzzer and voice warnings are advisory only, cannot
          physically stop a vehicle, and must never replace operator attention or certified safety
          equipment. All webcam processing runs locally inside your browser without external
          uploads.
        </p>
      </div>
    </footer>
  );
}
