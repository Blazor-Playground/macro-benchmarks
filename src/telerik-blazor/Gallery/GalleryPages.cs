namespace TelerikBlazorDemos;

public sealed record GalleryPage(string Application, string Title, string Path);

/// <summary>Every routed sample page, in walkthrough order. Paths are relative to the base URI.</summary>
public static class GalleryPages
{
    public static readonly IReadOnlyList<GalleryPage> All =
    [
        new("Healthcare", "Home", "healthcare"),
        new("Healthcare", "Schedule", "healthcare/schedule"),
        new("Healthcare", "Patients", "healthcare/patients"),
        new("Healthcare", "Patient profile", "healthcare/patient/1"),
        new("Healthcare", "Clinical analytics", "healthcare/clinical-analytics"),
        new("Healthcare", "Lab results", "healthcare/labs"),
        new("Healthcare", "Messages", "healthcare/messages"),
        new("Healthcare", "Providers", "healthcare/providers"),
        new("Healthcare", "Notifications", "healthcare/notifications"),
        new("Healthcare", "Help", "healthcare/help"),
        new("Healthcare", "Settings", "healthcare/settings"),
        new("Healthcare", "Profile", "healthcare/profile"),
        new("Healthcare", "Intake", "healthcare/intake"),
        new("Healthcare", "Sign in", "healthcare/login"),
        new("Healthcare", "Register", "healthcare/register"),
        new("Financial dashboard", "Overview", "finance"),
        new("Financial dashboard", "Transactions", "finance/transactions"),
        new("Financial dashboard", "Transaction details", "finance/transactions/1"),
        new("Financial dashboard", "Investments", "finance/investments"),
        new("Financial dashboard", "Analytics", "finance/analytics"),
        new("Financial dashboard", "AI assistant", "finance/ai-assistant"),
        new("Financial dashboard", "Notifications", "finance/notifications"),
        new("Financial dashboard", "Help & support", "finance/help"),
        new("Financial dashboard", "Settings", "finance/settings"),
    ];
}
