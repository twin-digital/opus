interface Props {
  text: string | undefined
}

const Badge = ({ text = '' }: Props) => <p>{text}</p>

export default Badge
