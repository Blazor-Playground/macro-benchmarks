using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;

namespace Uno.Gallery.Views.Samples
{
	[SamplePage(SampleCategory.UIComponents, "WebView", Description = "This control hosts a web page or HTML content within an application.", DocumentationLink = "https://learn.microsoft.com/en-us/windows/windows-app-sdk/api/winrt/microsoft.ui.xaml.controls.webview2")]
	public sealed partial class WebViewSamplePage : Page
	{
		// The offline benchmark hosts local HTML instead of navigating to https://platform.uno/.
		private const string SampleHtml =
			"<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>Uno Platform</title>" +
			"<style>body{font-family:sans-serif;margin:24px;color:#242424}h1{color:#7a67f8}</style></head>" +
			"<body><h1>Uno Platform</h1><p>This page is hosted in a WebView2 control.</p>" +
			"<ul><li>WebAssembly</li><li>Android</li><li>iOS</li><li>macOS</li><li>Linux</li><li>Windows</li></ul></body></html>";

		public WebViewSamplePage()
		{
			this.InitializeComponent();
		}

		private async void OnWebViewLoaded(object sender, RoutedEventArgs e)
		{
			if (sender is WebView2 webView)
			{
				await webView.EnsureCoreWebView2Async();
				webView.NavigateToString(SampleHtml);
			}
		}
	}
}
