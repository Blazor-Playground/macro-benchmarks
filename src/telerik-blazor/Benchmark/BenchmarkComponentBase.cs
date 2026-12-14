using Microsoft.AspNetCore.Components;

namespace TelerikBlazorDemos;

/// <summary>Holds the route-render acknowledgment until asynchronous page initialization has completed.</summary>
public class BenchmarkComponentBase : ComponentBase
{
    [Inject]
    private RenderTracker Tracker { get; set; } = null!;

    public override async Task SetParametersAsync(ParameterView parameters)
    {
        Task initialization = base.SetParametersAsync(parameters);
        if (initialization.IsCompletedSuccessfully)
        {
            return;
        }

        Tracker.BeginInitialization();
        try
        {
            await initialization;
        }
        finally
        {
            Tracker.EndInitialization();
        }
    }
}
