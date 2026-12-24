# Use Jekyll's highlighter for the HTML documentation and the gallery's
# copyable examples. The portable pages can still run without Jekyll.
require "cgi"
require "rouge"

module MathWidgetsCode
  # Mathplot uses Python-style expressions and comments.
  class Mathplot < Rouge::Lexers::Python
    tag "mathplot"
  end

  # A single copyable HTML format for both lessons and gallery examples.
  module Examples
    def widget_formulas(script)
      # Match inline labels too, excluding JavaScript template substitutions.
      script.match?(/\b(?:s\.math|(?:mw|MathWidgets)\.matrix)\b|\$(?!\{)[^$\n]+\$/)
    end

    def widget_document(tag, title, script, css)
      style = "<style>\n#{indent_code(css)}\n</style>\n" unless css.to_s.empty?
      math = %(<script src="mathjax-svg.js"></script>\n) if widget_formulas(script)
      <<~HTML.rstrip
        <!doctype html>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>#{CGI.escapeHTML(title)}</title>
        #{style}<script src="math-widgets.js"></script>
        #{math}<#{tag}></#{tag}>

        <script>
        #{indent_code(script)}
        </script>
      HTML
    end

    private

    def indent_code(source)
      source.rstrip.gsub(/^(?=.)/, "  ")
    end
  end
  extend Examples

  def self.reference(body)
    body.gsub(%r{<pre( data-file="([^"]+)")?><code>(.*?)</code></pre>}m) do
      attrs, file, code = Regexp.last_match.captures
      language = case file
                 when "HTML", /\.html\z/ then "html"
                 when "CSS", /\.css\z/ then "css"
                 when "Terminal" then "shell"
                 when "YAML" then "yaml"
                 when /\.qmd\z/ then "markdown"
                 when "mathplot" then "mathplot"
                 else "javascript"
                 end
      tokens = Rouge.highlight(CGI.unescapeHTML(code), language, "html")
      %(<pre class="highlight"#{attrs}><code class="language-#{language}" data-lang="#{language}">#{tokens}</code></pre>)
    end
  end

  def self.gallery(page)
    cards = page.content.scan(%r{<a [^>]*id="([a-z0-9-]+)" [^>]*data-topic="[^"]+"[^>]*>([^<]+)</a>})
    cards.map do |tag, title|
      base = File.join(page.site.source, "widgets", "examples", tag)
      css = File.read(base + ".css") if File.file?(base + ".css")
      html = widget_document(tag, CGI.unescapeHTML(title), File.read(base + ".js"), css)
      %(<template id="code-#{tag}" data-example-src="examples/#{tag}.js">#{Rouge.highlight(html, "html", "html")}</template>)
    end.join("\n")
  end
end

Liquid::Template.register_filter(MathWidgetsCode::Examples)

Jekyll::Hooks.register :pages, :post_convert do |page|
  next unless page.data["mathwidgets_docs"]

  case page.path
  when "widgets/reference.html"
    page.content = MathWidgetsCode.reference(page.content)
  when "widgets/index.html"
    page.content += MathWidgetsCode.gallery(page)
  end
end
