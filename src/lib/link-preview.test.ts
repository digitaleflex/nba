import { describe, expect, it } from "vitest"
import {
  decodeHtmlEntities,
  extractFirstUrl,
  extractUrls,
  isPrivateIp,
  parseHttpUrl,
  parseLinkPreview,
} from "./link-preview"

describe("extractUrls", () => {
  it("détecte les URLs http(s) et retire la ponctuation finale", () => {
    expect(extractUrls("Va voir https://example.com/page?x=1.")).toEqual([
      "https://example.com/page?x=1",
    ])
    expect(extractUrls("(cf. http://example.com/a)")).toEqual(["http://example.com/a"])
  })

  it("gère les liens markdown et déduplique", () => {
    const text = "[doc](https://example.com/a) puis https://example.com/a et http://b.test/x"
    expect(extractUrls(text)).toEqual(["https://example.com/a", "http://b.test/x"])
  })

  it("retourne une liste vide sans URL", () => {
    expect(extractUrls("bonjour")).toEqual([])
    expect(extractFirstUrl("bonjour")).toBeNull()
  })
})

describe("parseHttpUrl", () => {
  it("accepte http/https standards", () => {
    expect(parseHttpUrl("https://example.com/a?b=1")?.hostname).toBe("example.com")
    expect(parseHttpUrl("http://example.com:80/")?.hostname).toBe("example.com")
  })

  it("refuse les schémas dangereux, identifiants et ports exotiques", () => {
    expect(parseHttpUrl("javascript:alert(1)")).toBeNull()
    expect(parseHttpUrl("file:///etc/passwd")).toBeNull()
    expect(parseHttpUrl("ftp://example.com/")).toBeNull()
    expect(parseHttpUrl("https://user:pass@example.com/")).toBeNull()
    expect(parseHttpUrl("http://example.com:8080/")).toBeNull()
    expect(parseHttpUrl("pas une url")).toBeNull()
  })
})

describe("isPrivateIp", () => {
  it("détecte les plages IPv4 privées/réservées", () => {
    for (const ip of [
      "127.0.0.1",
      "10.0.0.5",
      "172.16.3.4",
      "172.31.255.255",
      "192.168.1.1",
      "169.254.169.254",
      "100.64.0.1",
      "0.0.0.0",
      "224.0.0.1",
      "255.255.255.255",
      "198.18.0.1",
    ]) {
      expect(isPrivateIp(ip), ip).toBe(true)
    }
  })

  it("laisse passer les IPv4 publiques", () => {
    for (const ip of ["8.8.8.8", "93.184.216.34", "172.32.0.1", "192.169.0.1"]) {
      expect(isPrivateIp(ip), ip).toBe(false)
    }
  })

  it("détecte les plages IPv6 privées et les IPv4 embarquées", () => {
    for (const ip of [
      "::",
      "::1",
      "fe80::1",
      "fc00::1",
      "fd12:3456::1",
      "ff02::1",
      "2001:db8::1",
      "::ffff:127.0.0.1",
      "::ffff:192.168.0.1",
      "64:ff9b::10.0.0.1",
    ]) {
      expect(isPrivateIp(ip), ip).toBe(true)
    }
  })

  it("laisse passer les IPv6 publiques", () => {
    expect(isPrivateIp("2606:4700:4700::1111")).toBe(false)
    expect(isPrivateIp("2001:4860:4860::8888")).toBe(false)
  })

  it("fail-closed sur une valeur invalide", () => {
    expect(isPrivateIp("pas-une-ip")).toBe(true)
    expect(isPrivateIp("999.1.1.1")).toBe(true)
  })
})

describe("decodeHtmlEntities", () => {
  it("décode les entités nommées et numériques", () => {
    expect(decodeHtmlEntities("A &amp; B &quot;ok&quot; &#39;x&#x27;")).toBe("A & B \"ok\" 'x'")
    expect(decodeHtmlEntities("&inconnu;")).toBe("&inconnu;")
  })
})

describe("parseLinkPreview", () => {
  it("extrait les métadonnées Open Graph quel que soit l'ordre des attributs", () => {
    const html = `
      <html><head>
        <meta content="Titre &amp; suite" property="og:title">
        <meta property="og:description" content="Une description" />
        <meta property="og:image" content="/img/cover.png">
        <meta property="og:site_name" content="Mon site">
      </head></html>`
    const preview = parseLinkPreview(html, "https://example.com/article")
    expect(preview).toEqual({
      url: "https://example.com/article",
      title: "Titre & suite",
      description: "Une description",
      image: "https://example.com/img/cover.png",
      siteName: "Mon site",
    })
  })

  it("se rabat sur <title> et la meta description, puis Twitter Card", () => {
    const html = `<title>  Mon  titre </title><meta name="description" content="Desc">`
    expect(parseLinkPreview(html, "https://example.com/")).toMatchObject({
      title: "Mon titre",
      description: "Desc",
    })

    const twitter = `<meta name="twitter:title" content="T"><meta name="twitter:description" content="D">`
    expect(parseLinkPreview(twitter, "https://example.com/")).toMatchObject({
      title: "T",
      description: "D",
    })
  })

  it("refuse les images non http(s) et les bases invalides", () => {
    const html = `<meta property="og:title" content="T"><meta property="og:image" content="data:image/png;base64,xx">`
    expect(parseLinkPreview(html, "https://example.com/")?.image).toBeNull()
    expect(parseLinkPreview(html, "pas-une-url")).toBeNull()
  })

  it("retourne null sans aucune métadonnée exploitable", () => {
    expect(parseLinkPreview("<html><body>rien</body></html>", "https://example.com/")).toBeNull()
  })
})
