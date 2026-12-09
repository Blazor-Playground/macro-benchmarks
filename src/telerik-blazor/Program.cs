using BlazorFinancialDashboard.Services;
using BlazorHealthcareApp.Services;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.AspNetCore.Components.WebAssembly.Hosting;
using TelerikBlazorDemos;

var builder = WebAssemblyHostBuilder.CreateDefault(args);
builder.RootComponents.Add<App>("#app");
builder.RootComponents.Add<HeadOutlet>("head::after");
builder.Services.AddTelerikBlazor();
builder.Services.AddScoped<RenderTracker>();

builder.Services.AddScoped<PatientService>();
builder.Services.AddScoped<AppointmentService>();
builder.Services.AddScoped<TaskService>();
builder.Services.AddScoped<AlertService>();
builder.Services.AddScoped<StaffService>();
builder.Services.AddScoped<AnalyticsService>();
builder.Services.AddScoped<AIChatService>();

builder.Services.AddSingleton<AIAssistantService>();
builder.Services.AddSingleton<AccountService>();
builder.Services.AddScoped<CardService>();
builder.Services.AddSingleton<InvestmentService>();
builder.Services.AddScoped<NotificationService>();
builder.Services.AddSingleton<PaymentMethodService>();
builder.Services.AddSingleton<SearchService>();
builder.Services.AddSingleton<StockPointService>();
builder.Services.AddSingleton<TransactionService>();
builder.Services.AddScoped<UserService>();

await builder.Build().RunAsync();
