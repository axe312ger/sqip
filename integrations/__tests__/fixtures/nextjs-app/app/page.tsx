import Image from 'next/image'
import image from '../public/test.jpg'
import preview from '../public/test.jpg?sqip'

export default function Home() {
  return (
    <main>
      <h1>SQIP Next.js Test</h1>
      <div id="static">
        <Image
          src={image}
          alt="Static image"
          width={320}
          height={200}
          placeholder={preview.metadata.dataURI}
        />
      </div>
      <div id="public">
        <Image
          src="/test.jpg"
          alt="Public image"
          width={320}
          height={200}
          placeholder={preview.metadata.dataURI}
        />
      </div>
      <p id="neighbor">Neighbor</p>
    </main>
  )
}
