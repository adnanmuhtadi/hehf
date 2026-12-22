import { CalendarPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { buildIcs, googleCalendarUrl, type StayEvent } from "@/lib/calendarEvent";

interface AddToCalendarButtonProps {
  stay: StayEvent;
  className?: string;
  size?: "sm" | "default";
}

/** "Add to calendar" for a confirmed stay: Google, or a file for Apple / Outlook. */
const AddToCalendarButton = ({ stay, className, size = "default" }: AddToCalendarButtonProps) => {
  const downloadIcs = () => {
    const blob = new Blob([buildIcs(stay)], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `hehf-${stay.reference}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size={size} className={className}>
          <CalendarPlus className="h-4 w-4 mr-2" />
          Add to calendar
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <a href={googleCalendarUrl(stay)} target="_blank" rel="noopener noreferrer">
            Google Calendar
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={downloadIcs}>Apple Calendar</DropdownMenuItem>
        <DropdownMenuItem onSelect={downloadIcs}>Outlook</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default AddToCalendarButton;
