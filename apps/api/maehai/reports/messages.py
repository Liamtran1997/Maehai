"""What the reports can refuse."""
from maehai.core.errors import Message

REPORT_DATES_MISSING = Message("REPORT_DATES_MISSING", "Choose the first and the last day")
REPORT_DATES_REVERSED = Message("REPORT_DATES_REVERSED", "The last day must not be before the first")
REPORT_DATES_FUTURE = Message("REPORT_DATES_FUTURE", "Days that are still to come have no figures")
REPORT_TOO_LONG = Message("REPORT_TOO_LONG", "A report can cover up to {days} days")
