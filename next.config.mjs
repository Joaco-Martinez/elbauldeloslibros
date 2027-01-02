/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // La saga de Harry Potter de $135.000 no entra más: los links viejos (chats, Google) van a la de caja azul.
  async redirects() {
    return [{ source: '/sagas/harry-potter', destination: '/sagas/harry-potter-caja-azul', permanent: false }];
  },
  // Photo y bookImage leen /public con fs al renderizar. En Vercel, cuando una página
  // se regenera (revalidate / revalidatePath), /public no está en la función salvo que se incluya.
  outputFileTracingIncludes: {
    '/**': ['./public/images/**/*'],
  },
};

export default nextConfig;
