namespace TelerikBlazorDemos;

public sealed class RenderTracker
{
    public int Generation { get; private set; }
    public int Pending { get; private set; }
    public event Action? Changed;

    private bool navigating;

    // App re-renders when OnNavigateAsync is invoked, before the Router renders the new route; hold the signal until RouteRendered runs.
    public void BeginNavigation()
    {
        Generation++;
        if (!navigating)
        {
            navigating = true;
            Pending++;
        }
    }

    public void EndNavigation()
    {
        if (navigating)
        {
            navigating = false;
            EndInitialization();
        }
    }

    public void BeginInitialization() => Pending++;

    public void EndInitialization()
    {
        Pending--;
        if (Pending == 0)
        {
            Changed?.Invoke();
        }
    }
}
